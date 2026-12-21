// Main-wallet preview. No private keys and no broadcasts.
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CHAIN_ID,
  WORLD,
  address,
  aggregate,
  cast,
  createRpc,
  decode,
  recordAddress,
  recordCall,
  requireContractCode,
  requireValue,
  resourceId,
  staticRecord,
  uint,
  verifiedSnapshot,
  createLocalMarketRpc,
} from "./check-buy-silver.mjs";
const token = "0xfa81c13f979f0dff4a40b68c4aba147fa0723333";
const view = (target, sig, ...args) => [target, cast("calldata", sig, ...args)];
function addr(data) {
  requireValue(/^0x0{24}[a-f0-9]{40}$/i.test(data), "Invalid address result");
  return "0x" + data.slice(26).toLowerCase();
}
export function parseMarketOrder(text, player, chainId, world) {
  const lines = text.trim().split(/\r?\n/);
  requireValue(
    lines.length === 2 && lines[0] === "DARKFOREST_ARTIFACT_MARKET",
    "Invalid market header",
  );
  const o = JSON.parse(lines[1]);
  const fields = [
    "kind",
    "version",
    "action",
    "chainId",
    "world",
    "player",
    "market",
    "nft",
    "paymentToken",
    "artifactId",
    "seller",
    "priceWei",
    "nonce",
  ];
  requireValue(
    o?.kind === "darkforest-artifact-market" &&
      o.version === 1 &&
      Object.keys(o).length === fields.length &&
      fields.every((k) => Object.hasOwn(o, k)),
    "Invalid market format",
  );
  requireValue(
    o.chainId === chainId &&
      address(o.world, "World") === world &&
      address(o.player, "player") === address(player, "signer"),
    "Wrong chain, World or signer",
  );
  requireValue(
    address(o.paymentToken, "token") === token,
    "Wrong payment token",
  );
  address(o.nft, "collection");
  address(o.market, "market");
  const seller = address(o.seller, "seller"),
    isOwner = seller === address(player, "signer");
  const serial = uint(o.nonce, "nonce"),
    price = uint(o.priceWei, "price");
  requireValue(
    ["buy", "cancel", "list"].includes(o.action) &&
      isOwner === (o.action !== "buy") &&
      (serial === 0n) === (o.action === "list") &&
      price > 0n &&
      price % 100n === 0n,
    "Invalid action, seller, nonce or price",
  );
  return o;
}
export async function planCopiedMarket({
  rpc,
  text,
  player,
  signerChainId,
  localWorld,
}) {
  const chainId = localWorld ? 31337 : CHAIN_ID,
    world = localWorld ? address(localWorld, "local World") : WORLD;
  requireValue(chainId === signerChainId, "Wrong signer chain");
  const order = parseMarketOrder(text, player, chainId, world);
  return planMarket({
    rpc,
    action: order.action,
    player,
    artifactId: order.artifactId,
    amount: order.priceWei,
    serial: order.nonce,
    order,
    chainId,
    world,
  });
}
export async function planMarket({
  rpc,
  action,
  player,
  artifactId,
  amount,
  serial,
  order,
  chainId = CHAIN_ID,
  world = WORLD,
}) {
  const from = address(player, "player");
  const id = uint(artifactId, "artifact");
  requireValue(
    ["list", "cancel", "buy"].includes(action) && id > 0n && id <= 0xffffffffn,
    "Invalid order",
  );
  const price = action === "cancel" ? 0n : uint(amount, "AIPRO base units");
  if (action !== "cancel")
    requireValue(
      price > 0n && price % 100n === 0n,
      "Invalid market price precision",
    );
  const block = await verifiedSnapshot(rpc, chainId, world);
  const read = (...calls) => aggregate(rpc, block.number, calls);
  const [art, config] = await read(
    ...["ArtifactNFT", "DFXStarConfig"].map((name) => [
      world,
      recordCall(resourceId("tb", "df", name))[1],
    ]),
  );
  const nft = recordAddress(staticRecord(art, 20, "NFT"), 0, "collection");
  requireValue(
    recordAddress(staticRecord(config, 102, "config"), 20, "token") === token,
    "Wrong payment token",
  );
  const [venue, origin, holder, approved, unlock] = await read(
    view(nft, "market()"),
    view(nft, "seasonWorld()"),
    view(nft, "ownerOf(uint256)", artifactId),
    view(nft, "getApproved(uint256)", artifactId),
    view(nft, "depositAvailableAt(uint256)", artifactId),
  );
  const market = address(addr(venue), "market");
  requireValue(addr(origin) === world, "Wrong season");
  if (order)
    requireValue(
      address(order.nft, "NFT") === nft &&
        address(order.market, "market") === market,
      "Wrong collection or market",
    );
  await requireContractCode(rpc, market, block.number, "market");
  const [collection, currency, offer, rate, ...funds] = await read(
    view(market, "collection()"),
    view(market, "paymentToken()"),
    view(market, "listings(uint256)", artifactId),
    view(market, "burnBps()"),
    ...(action === "buy"
      ? [
          view(token, "balanceOf(address)", from),
          view(token, "allowance(address,address)", from, market),
        ]
      : []),
  );
  requireValue(
    addr(collection) === nft && addr(currency) === token,
    "Wrong pair",
  );
  requireValue(
    /^0x[0-9a-f]{64}$/i.test(rate) && BigInt(rate) <= 10000n,
    "Invalid market burn rate",
  );
  const burnBps = BigInt(rate);
  const burn = (price * burnBps) / 10000n;
  const [seller, ask, nonce] = decode(
    "listings(uint256)(address,uint256,uint256)",
    offer,
  );
  if (order && action !== "list")
    requireValue(
      address(seller, "seller") === address(order.seller, "seller") &&
        BigInt(ask) === BigInt(order.priceWei),
      "Listing changed",
    );
  let to = market,
    data;
  if (action === "list") {
    requireValue(
      addr(holder) === from && BigInt(seller) === 0n,
      "Not available",
    );
    if (addr(approved) !== market) {
      to = nft;
      data = cast("calldata", "approve(address,uint256)", market, artifactId);
    } else data = cast("calldata", "list(uint256,uint256)", artifactId, amount);
  } else {
    requireValue(
      addr(holder) === market &&
        BigInt(nonce) === uint(serial, "listing nonce") &&
        BigInt(nonce) > 0n,
      "Stale listing",
    );
    if (action === "cancel") {
      requireValue(address(seller, "seller") === from, "Not seller");
      data = cast("calldata", "cancel(uint256)", artifactId);
    } else {
      requireValue(
        address(seller, "seller") !== from && BigInt(ask) === price,
        "Wrong seller or price",
      );
      requireValue(BigInt(funds[0]) >= price, "Insufficient AIPRO");
      if (BigInt(funds[1]) < price) {
        to = token;
        data = cast(
          "calldata",
          "approve(address,uint256)",
          market,
          BigInt(funds[1]) === 0n ? amount : "0",
        );
      } else
        data = cast(
          "calldata",
          "buy(uint256,uint256,uint256)",
          artifactId,
          amount,
          serial,
        );
    }
  }
  const transaction = { from, to, value: "0x0", data };
  const result = await rpc("eth_call", [transaction, block.number]);
  requireValue(
    result === "0x" || (to === token && /^0x0{63}1$/.test(result)),
    "Simulation failed",
  );
  requireValue(
    (await rpc("eth_getBlockByNumber", [block.number, false]))?.hash ===
      block.hash,
    "Snapshot changed",
  );
  return {
    chainId,
    world,
    requestedAction: action,
    listingNonce: String(nonce),
    listingPriceWei: action === "list" ? amount : String(ask),
    blockNumber: block.number,
    nft,
    market,
    token,
    artifactId,
    seller: action === "list" ? from : seller,
    price: String(price),
    burnBps: Number(burnBps),
    settlementRate: "live-at-purchase",
    burn: String(burn),
    proceeds: String(price - burn),
    depositAvailableAt: String(BigInt(unlock)),
    action: to === market ? action : "approve",
    rerunAfterApproval: to !== market,
    transaction,
  };
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  if (process.argv[2]?.startsWith("--")) {
    const { values } = parseArgs({
      options: {
        "order-file": { type: "string" },
        player: { type: "string" },
        "signer-chain-id": { type: "string" },
        "local-world": { type: "string" },
        rpc: { type: "string" },
      },
    });
    const localWorld = values["local-world"];
    requireValue(
      values["order-file"] && values.player && values["signer-chain-id"],
      "Expected --order-file, --player and --signer-chain-id",
    );
    const rpc = localWorld
      ? createLocalMarketRpc(values.rpc)
      : createRpc(
          values.rpc ||
            process.env.BSC_RPC_URL ||
            "https://bsc-rpc.publicnode.com",
        );
    console.log(
      JSON.stringify(
        await planCopiedMarket({
          rpc,
          player: values.player,
          text: readFileSync(values["order-file"], "utf8"),
          signerChainId: Number(values["signer-chain-id"]),
          localWorld,
        }),
        null,
        2,
      ),
    );
  } else {
    const [action, player, artifactId, amount, serial] = process.argv.slice(2);
    const rpc = createRpc(
      process.env.BSC_RPC_URL || "https://bsc-rpc.publicnode.com",
    );
    console.log(
      JSON.stringify(
        await planMarket({
          rpc,
          action,
          player,
          artifactId,
          amount,
          serial: action === "cancel" ? amount : serial,
        }),
        null,
        2,
      ),
    );
  }
}
