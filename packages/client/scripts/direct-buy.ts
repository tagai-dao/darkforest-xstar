import { createPublicClient, getAddress, http, parseEther } from "viem";
import { bsc } from "viem/chains";
import {
  quoteHomeTokenBuy,
  directBuyTransaction,
} from "../src/Frontend/Pages/homePurchases";

const [asset, bnb, minimumRaw] = process.argv.slice(2);
const token = getAddress(asset);
if (
  ![
    "0xfa81c13f979f0dff4a40b68c4aba147fa0723333",
    "0x935fb3d106c259840d4abe96351867fb63123333",
  ].includes(token.toLowerCase())
)
  throw new Error("Unknown game token");
const client = createPublicClient({
  chain: bsc,
  transport: http(process.env.BSC_RPC_URL || "https://bsc-rpc.publicnode.com"),
});
if ((await client.getChainId()) !== 56) throw new Error("Wrong chain");
const amount = parseEther(bnb);
if (amount <= 0n) throw new Error("Positive BNB required");
const quote = await quoteHomeTokenBuy(client, token, amount, true);
const deadline = BigInt(Math.floor(Date.now() / 1000) + 180);
const transaction = minimumRaw
  ? directBuyTransaction(quote, BigInt(minimumRaw), deadline)
  : undefined;
console.log(
  JSON.stringify(
    {
      chainId: 56,
      token,
      amount,
      expectedOut: quote.out,
      decimals: quote.decimals,
      router: quote.route?.router,
      minimumRaw,
      deadline,
      transaction,
    },
    (_, v) => (typeof v === "bigint" ? String(v) : v),
  ),
);
