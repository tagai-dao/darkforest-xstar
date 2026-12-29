import { t } from "@frontend/i18n/locale";
import { type Address, formatEther, type Hex, parseEther } from "viem";
import type { PrivateKeyAccount } from "viem/accounts";

import type { chain, Scope } from "./session";

export const proxyMinimum = parseEther("0.001");
export const proxyTopUp = parseEther("0.005");
export type FundingProof = { nonce: number; expires: number; signature: Hex };

export function fundingHint(symbol: string, needsDeposit = false) {
  const details = t(
    "代理余额低于 {1} {0} 时，主钱包需确认转入 {2} {0}，并另留手续费。",
    symbol,
    formatEther(proxyMinimum),
    formatEther(proxyTopUp),
  );
  return needsDeposit
    ? t("请先自行给主钱包充值 {0}。", symbol) + " " + details
    : details;
}

// Only the proxy signs this short-lived address check. It cannot move funds or bind the burner.
export async function proveProxy(
  { world, player }: Scope,
  account: PrivateKeyAccount,
  chainId: number,
  nonce: number,
  timestamp: bigint,
): Promise<FundingProof> {
  const expires = Number(timestamp) + 300;
  const signature = await account.signTypedData({
    domain: {
      name: "Dark Forest Proxy Funding",
      version: "1",
      chainId,
      verifyingContract: world,
    },
    types: {
      ProxyFunding: [
        { name: "player", type: "address" },
        { name: "proxy", type: "address" },
        { name: "amount", type: "uint256" },
        { name: "nonce", type: "uint256" },
        { name: "expires", type: "uint256" },
      ],
    },
    primaryType: "ProxyFunding",
    message: {
      player,
      proxy: account.address,
      amount: proxyTopUp,
      nonce: BigInt(nonce),
      expires: BigInt(expires),
    },
  });
  return { nonce, expires, signature };
}

export async function requireFundingBalance(
  client: Pick<
    typeof chain,
    "chain" | "getBalance" | "getGasPrice" | "estimateGas"
  >,
  player: Address,
  to: Address,
  value: bigint,
) {
  const balance = await client.getBalance({
    address: player,
    blockTag: "pending",
  });
  const insufficient = () =>
    Error(
      t(
        "主钱包余额不足。请先自行向主钱包 {0} 充值 {1}，需支付 {2} {1} 并预留手续费。",
        player,
        client.chain.nativeCurrency.symbol,
        formatEther(value),
      ),
    );
  if (balance <= value) throw insufficient();
  const gasPrice = await client.getGasPrice();
  if (balance < value + 21000n * gasPrice) throw insufficient();
  const gas = await client.estimateGas({
    account: player,
    to,
    value,
    gasPrice,
    blockTag: "pending",
  });
  if (balance < value + gas * gasPrice) throw insufficient();
}
