import { t } from "@frontend/i18n/locale";
import { maxUint256, parseEther, type Address } from "viem";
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
import { identity, localGame, roundWorld } from "./tagai";

export function gasTransferValue(text: string) {
  const amount = text.trim();
  if (!/^(?:\d+(?:\.\d{1,18})?|\.\d{1,18})$/.test(amount) || amount.length > 78)
    throw Error(t("请输入有效金额，最多 18 位小数"));
  const value = parseEther(amount);
  if (value <= 0n || value > maxUint256)
    throw Error(t("金额必须大于 0 且在有效范围内"));
  return value;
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
  const checkPlayer = () => {
    if (!localGame || identity()?.address.toLowerCase() !== expectedPlayer)
      throw Error(t("当前 TagAI 主钱包已变化，请重试"));
  };
  checkPlayer();
  if (isProxyPaused()) throw Error(t("请先恢复使用代理再提现 Gas"));
  if (value <= 0n || value > maxUint256 || expectedDelegate === expectedPlayer)
    throw Error(t("提现金额或代理地址无效"));
  const release = beginAction("withdraw-gas");
  if (!release) throw Error(t("上一笔操作确认后请重试"));
  try {
    if ((await chain.getChainId()) !== chain.chain.id)
      throw Error(t("本地测试链不匹配"));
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
    checkPlayer();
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
  const release = beginAction("withdraw-gas");
  if (!release) throw Error(t("上一笔操作确认后请重试"));
  try {
    if ((await chain.getChainId()) !== chain.chain.id)
      throw Error(t("本地测试链不匹配"));
    const account = await unlockByAddress(player, delegate, password);
    const [balance, gasPrice, gas] = await Promise.all([
      chain.getBalance({ address: account.address, blockTag: "pending" }),
      chain.getGasPrice(),
      chain.estimateGas({ account: account.address, to: player, value: 1n }),
    ]);
    const value = balance - gas * gasPrice;
    if (value <= 0n) throw Error(t("余额不足以支付转账手续费"));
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
