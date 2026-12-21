import assert from "node:assert/strict";
import { getAddress, parseEther, zeroAddress, formatEther, toHex } from "viem";
import {
  directBuyTransaction,
  quoteHomeTokenBuy,
} from "../../src/Frontend/Pages/homePurchases.ts";
import {
  query,
  read,
  token,
  registry,
  nft,
  amm,
  balance,
  order,
  payload,
  rejects,
  send,
  fund,
  block,
  rehearsal,
  quoteClient,
  snapshot,
} from "./chain.mjs";
import { context } from "./bind.mjs";

// Local fork roles. This account already has a Binance handle at the pinned block.
export const agent = getAddress("0x309101721Cc2C614d3684751a00a5Cca2b98BB9E");
export const player = getAddress("0x00000000000000000000000000000000f0010001");
export const other = getAddress("0x00000000000000000000000000000000f0010002");
export const signer = getAddress("0x00000000000000000000000000000000f0010003");
export const handle = (address) =>
  read(registry, "handleOf(address) view returns(string)", [address]);
export const nftOwner = (id, address = nft) =>
  read(address, "ownerOf(uint256) view returns(address)", [id]);
export const approve = (asset, spender, amount) =>
  payload(asset, "approve(address,uint256)", [spender, amount]);
const inventory = read(amm, "inventoryCount() view returns(uint256)");
const quoteFee = read(amm, "quoteNormalNativeFee() view returns(uint256)");
const count = read(nft, "nextTokenId() view returns(uint256)");
export const stakeStatus = (locker, address) =>
  read(locker, "isPlayerInActiveSeason(address) view returns(bool)", [address]);
export const deposit = (locker, id, beneficiary) =>
  payload(locker, "stake(uint256,address)", [id, beneficiary]);
export const sponsor = (id) =>
  getAddress("0x" + (0xf0020000n + id).toString(16).padStart(40, "0"));
export const transferNft = (from, to, id) =>
  payload(nft, "transferFrom(address,address,uint256)", [from, to, id]);
export const unlock = (locker, id) =>
  payload(locker, "withdraw(uint256)", [id]);

export async function buyBnb(account, ordinary) {
  const amount = parseEther("0.01");
  const market = await snapshot();
  const [before] = await market([balance(account)]);
  const q = await quoteHomeTokenBuy(
    quoteClient(market),
    token,
    amount,
    ordinary,
  );
  assert(q.out > 0n);
  const tx = ordinary
    ? directBuyTransaction(
        q,
        (q.out * 99n) / 100n,
        (await block()).timestamp + 300n,
      )
    : payload(
        token,
        "buyToken(uint256,address,uint16) payable",
        [q.out, zeroAddress, 100],
        amount,
      );
  if (ordinary)
    assert.equal(
      tx.to.toLowerCase(),
      "0x1906c1d672b88cd1b9ac7593301ca990f94eae07",
    );
  await send(
    account,
    tx,
    ordinary ? "Uniswap V4 BNB → AIPRO" : "TagAI V15 curve → AIPRO",
  );
  const [after] = await query(balance(account));
  assert(after - before >= (q.out * 99n) / 100n);
  console.log("AIPRO received", formatEther(after - before));
}

async function mint() {
  const [price, native, left, previous, available] = await query(
    read(nft, "communityTokenPrice() view returns(uint256)"),
    read(nft, "nativePrice() view returns(uint256)"),
    read(nft, "remainingPaidMints() view returns(uint256)"),
    count,
    balance(agent),
  );
  assert(left > 0n && price <= available);
  await send(agent, approve(token, nft, price), "approve mint payment");
  await send(
    agent,
    payload(nft, "mint(uint256) payable", [0n], native),
    "mint NFT",
  );
  const [id, owner, after] = await query(
    count,
    nftOwner(previous + 1n),
    balance(agent),
  );
  assert.equal(id, previous + 1n);
  assert.equal(owner, agent);
  assert.equal(available - after, price);
  return id;
}

async function trade(id) {
  const [before, fee, cost, stock] = await query(
    inventory,
    quoteFee,
    read(amm, "tokensPerNFT() view returns(uint256)"),
    balance(amm),
  );
  assert.equal(before, 0n);
  assert(stock >= cost);
  await send(agent, approve(nft, amm, id), "approve NFT sale");
  await send(
    agent,
    payload(amm, "sellNFT(uint256) payable", [id], fee),
    "sell into real Nutbox AMM",
  );
  const [after, head, holder, buyFee, oldBalance] = await query(
    inventory,
    read(amm, "oldestTokenId() view returns(uint256)"),
    nftOwner(id),
    quoteFee,
    balance(player),
  );
  assert.equal(after, 1n);
  assert.equal(head, id);
  assert.equal(holder, amm);
  assert(oldBalance >= cost);
  await send(player, approve(token, amm, cost), "approve AMM payment");
  await send(
    player,
    payload(amm, "buyNextNFT() payable", [], buyFee),
    "ordinary wallet buys inventory",
  );
  const [owned, newBalance, end] = await query(
    nftOwner(id),
    balance(player),
    inventory,
  );
  assert.equal(owned, player);
  assert.equal(oldBalance - newBalance, cost);
  assert.equal(end, 0n);
}

export async function assets(world) {
  const { locker, pool } = await context(world);
  assert.notEqual(pool, zeroAddress);
  const [reg, unreg, listed, pending, held] = await query(
    handle(agent),
    handle(player),
    read(token, "listed() view returns(bool)"),
    read(token, "listingPending() view returns(bool)"),
    balance(player, nft),
  );
  assert(reg && !unreg && !listed && !pending && held === 0n);
  for (const account of [agent, player, other, signer]) await fund(account);
  await rejects(
    player,
    order(world, "registerPlayer", ["early", player]),
    "registration before launch",
  );
  await buyBnb(player, true);
  await buyBnb(agent, false);
  const forPlayer = await mint();
  await trade(forPlayer);
  const forAgent = await mint();
  const [s1, s2] = await query(
    stakeStatus(locker, player),
    stakeStatus(locker, agent),
  );
  assert(!s1 && !s2);
  console.log(
    "NFT ownership confirmed, staking is optional",
    String(forPlayer),
    String(forAgent),
  );
}
if (process.argv[1]?.endsWith("/assets.mjs"))
  await rehearsal(() => assets(getAddress(process.argv[2])));
