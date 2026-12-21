// Exercise the normal V15 listing lifecycle in a throw-away Anvil snapshot.
import assert from "node:assert/strict";
import {
  encodeAbiParameters,
  parseAbiParameters,
  parseEther,
  formatEther,
  zeroAddress,
  zeroHash,
} from "viem";
import {
  directBuyTransaction,
  quoteHomeTokenBuy,
} from "../../src/Frontend/Pages/homePurchases.ts";
import { agent, player } from "./assets.mjs";
import {
  token,
  fund,
  payload,
  send,
  read,
  query,
  snapshot,
  block,
  saved,
  restore,
  rehearsal,
  quoteClient,
  balance,
} from "./chain.mjs";

const pump = "0x97f35B4631F4FFBF8050B17fAd6579D6F60A289D";
const wrapper = "0x3F7146D3D234Ed4C2021DE1A5B14da8754e6C577";
const quoter = "0xd0737C9762912dD34c3271197E362Aa736Df0926";
const manager = "0xa0FfB9c1CE1Fe56963B0321B32E7A0302114058b";
const fields =
  "address currency0,address currency1,address hooks,address poolManager,uint24 fee,bytes32 parameters";
const listed = read(token, "listed() view returns(bool)");
const pending = read(token, "listingPending() view returns(bool)");

async function list() {
  const [created, keeper, live, queued] = await query(
    read(pump, "createdTokens(address) view returns(bool)", [token]),
    read(pump, "listingKeeper() view returns(address)"),
    listed,
    pending,
  );
  assert(created && !live && !queued && keeper !== zeroAddress);
  await fund(agent, parseEther("110"));
  await fund(keeper);
  await send(
    agent,
    payload(
      token,
      "buyToken(uint256,address,uint16) payable",
      [0n, zeroAddress, 0],
      parseEther("100"),
    ),
    "complete curve on local fork",
  );
  const batch = await snapshot();
  const [waiting, amount, count, [router]] = await batch([
    pending,
    read(token, "componentListingNativeBudget() view returns(uint256)"),
    read(token, "componentCount() view returns(uint256)"),
    read(
      token,
      "listingInfrastructure() view returns(address,address,address,address)",
    ),
  ]);
  assert(waiting && amount > 0n && count > 0n);
  await assert.rejects(
    quoteHomeTokenBuy(quoteClient(batch), token, 1000000000000000n, true),
    /market unavailable/,
  );
  const legs = await batch(
    Array.from({ length: Number(count) }, (_, i) =>
      read(token, "componentAt(uint256) view returns(address,uint16,address)", [
        BigInt(i),
      ]),
    ),
  );
  let allocated = 0n;
  const quotes = await batch(
    legs.map(([asset, bps], i) => {
      const part =
        i === legs.length - 1
          ? amount - allocated
          : (amount * BigInt(bps)) / 10000n;
      allocated += part;
      return read(
        router,
        "quote(address,address,uint256) view returns(uint256)",
        [zeroAddress, asset, part],
      );
    }),
  );
  assert(quotes.every((q) => q > 0n));
  await send(
    keeper,
    payload(pump, "finalizeTokenListing(address,uint256[],uint256)", [
      token,
      quotes.map((q) => (q * 99n) / 100n),
      (await block()).timestamp + 300n,
    ]),
    "finalize official pool on local fork",
  );
  const [active, queue, poolId] = await query(
    listed,
    pending,
    read(token, "v4PoolId() view returns(bytes32)"),
  );
  assert(active && !queue && poolId !== zeroHash);
  return poolId;
}
export async function checkListing() {
  const before = await saved();
  try {
    const poolId = await list();
    console.log("Fork-only official pool", poolId);
    for (const account of [player, agent]) {
      const amount = parseEther("0.001");
      const market = await snapshot();
      const [initial, key] = await market([
        balance(account),
        read(
          manager,
          "poolIdToPoolKey(bytes32) view returns((" + fields + "))",
          [poolId],
        ),
      ]);
      const q = await quoteHomeTokenBuy(
        quoteClient(market),
        token,
        amount,
        account === player,
      );
      const min = (q.out * 99n) / 100n;
      const deadline = (await block()).timestamp + 300n;
      const tx =
        account === player
          ? directBuyTransaction(q, min, deadline)
          : payload(
              wrapper,
              "buyToken(address,uint8,bytes,uint256,address,uint256,address) payable",
              [
                token,
                3,
                encodeAbiParameters(
                  parseAbiParameters("(address quoter,(" + fields + ") pool)"),
                  [{ quoter, pool: key }],
                ),
                min,
                agent,
                deadline,
                zeroAddress,
              ],
              amount,
            );
      await send(
        account,
        tx,
        account === player
          ? "ordinary official pool"
          : "Binance handle via AgentSwapWrapper",
      );
      const [end] = await query(balance(account));
      assert(end - initial >= min);
      console.log("Net output", formatEther(end - initial));
    }
  } finally {
    await restore(before);
  }
  assert.deepEqual(await query(listed, pending), [false, false]);
  console.log("Restored initial market");
}
if (process.argv[1]?.endsWith("/listed.mjs")) await rehearsal(checkListing);
