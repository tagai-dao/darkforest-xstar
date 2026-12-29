import { t } from "@frontend/i18n/locale";
import { type Address, maxUint256, parseEther } from "viem";

import { browserAction, waitForAction } from "./history";
import { beginAction } from "./pending";
import {
  chain,
  isProxyPaused,
  localAccount,
  matches,
  session,
  unlockByAddress,
  wallet,
} from "./session";
import { identity, roundWorld } from "./tagai";
import { nativeBalance, verifiedMulticall } from "./worldSnapshot";

export function gasTransferValue(text: string) {
  const amount = text.trim();
  if (!/^(?:\d+(?:\.\d{1,18})?|\.\d{1,18})$/.test(amount) || amount.length > 78)
    throw Error(t("请输入有效金额，最多 18 位小数"));
  const value = parseEther(amount);
  if (value <= 0n || value > maxUint256)
    throw Error(t("金额必须大于 0 且在有效范围内"));
  return value;
}

function checkMainWallet(player: Address) {
  if (identity()?.address.toLowerCase() !== player.toLowerCase())
    throw Error(t("当前 TagAI 主钱包已变化，请重试"));
}

export async function withdrawProxyGas(
  player: Address,
  delegate: Address,
  value: bigint,
  password: string,
) {
  const scope = { player, world: roundWorld };
  const expectedPlayer = player.toLowerCase();
  const expectedDelegate = delegate.toLowerCase();
  checkMainWallet(player);
  if (isProxyPaused()) throw Error(t("请先恢复使用代理再提现 Gas"));
  if (value <= 0n || value > maxUint256 || expectedDelegate === expectedPlayer)
    throw Error(t("提现金额或代理地址无效"));
  const release = beginAction("withdraw-gas");
  if (!release) throw Error(t("上一笔操作确认后请重试"));
  try {
    if ((await chain.getChainId()) !== chain.chain.id)
      throw Error(t("游戏链不匹配"));
    const current = session();
    const active = current && matches(scope, current) ? current : undefined;
    const account = active?.account ?? (await localAccount(scope, password));
    if (account.address.toLowerCase() !== expectedDelegate)
      throw Error(t("代理钱包地址已变化，请重试"));
    const [balance, gasPrice] = await Promise.all([
      chain.getBalance({ address: account.address, blockTag: "pending" }),
      chain.getGasPrice(),
    ]);
    const insufficient = t("代理钱包余额不足，请减少提现金额并留出本次手续费");
    if (balance < value + 21000n * gasPrice) throw Error(insufficient);
    const transfer = {
      account: account.address,
      to: player,
      value,
      gasPrice,
    } as const;
    const gas = await chain.estimateGas({ ...transfer, blockTag: "pending" });
    if (balance < value + gas * gasPrice) throw Error(insufficient);
    checkMainWallet(player);
    if (active && session() !== active)
      throw Error(t("代理钱包已变化，请重试"));

    const hash = await wallet.sendTransaction({
      ...transfer,
      account,
      gas,
      type: "legacy",
    });
    const receipt = await waitForAction(
      scope,
      browserAction("withdraw-gas", hash, undefined, "browser"),
    ).catch(() => {
      throw Error(t("已提交提现，尚未确认。请先查看动作记录 · {0}", hash));
    });
    if (receipt.status !== "success") throw Error(t("Gas 提现未成功"));
  } finally {
    release();
  }
}

/**
 * 把旧代理的余额全部转回主钱包。由旧代理自己签名，只能转给它所属的玩家。
 */
export async function drainProxyGas(
  player: Address,
  delegate: Address,
  password: string,
) {
  checkMainWallet(player);
  if (delegate.toLowerCase() === player.toLowerCase())
    throw Error(t("提现金额或代理地址无效"));
  const release = beginAction("withdraw-gas");
  if (!release) throw Error(t("上一笔操作确认后请重试"));
  try {
    if ((await chain.getChainId()) !== chain.chain.id)
      throw Error(t("游戏链不匹配"));
    const account = await unlockByAddress(player, delegate, password);
    if (account.address.toLowerCase() !== delegate.toLowerCase())
      throw Error(t("代理钱包地址已变化，请重试"));
    const [balance, gasPrice, gas] = await Promise.all([
      chain.getBalance({ address: account.address, blockTag: "pending" }),
      chain.getGasPrice(),
      chain.estimateGas({ account: account.address, to: player, value: 1n }),
    ]);
    const value = balance - gas * gasPrice;
    if (value <= 0n) throw Error(t("余额不足以支付转账手续费"));
    checkMainWallet(player);
    const hash = await wallet.sendTransaction({
      account,
      to: player,
      value,
      gas,
      gasPrice,
      type: "legacy",
    });
    const receipt = await waitForAction(
      { player, world: roundWorld },
      browserAction("withdraw-gas", hash, undefined, "browser"),
    ).catch(() => {
      throw Error(t("已提交提现，尚未确认。请先查看动作记录 · {0}", hash));
    });
    if (receipt.status !== "success") throw Error(t("Gas 提现未成功"));
  } finally {
    release();
  }
}

export async function proxyBalances(addresses: Address[]) {
  if (!addresses.length) return [];
  if ((await chain.getChainId()) !== chain.chain.id)
    throw Error(t("游戏链不匹配"));
  const fixed = await verifiedMulticall(
    chain,
    await chain.getBlockNumber({ cacheTime: 0 }),
  );
  const balances: { delegate: Address; balance: bigint }[] = [];
  for (let start = 0; start < addresses.length; start += 64) {
    const delegates = addresses.slice(start, start + 64);
    const rows = await chain.multicall({
      ...fixed,
      contracts: delegates.map(nativeBalance),
    });
    delegates.forEach((delegate, index) => {
      const balance = rows[index];
      if (typeof balance !== "bigint") throw Error(t("暂时无法读取"));
      balances.push({ delegate, balance });
    });
  }
  return balances;
}
