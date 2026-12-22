import { beginAction } from "@backend/BrowserWallet/pending";
import { OrderButton } from "../Components/OrderSpinner";
import {
  gasTransferValue,
  withdrawProxyGas,
} from "@backend/BrowserWallet/proxyGas";
import {
  openGameSigner,
  type GameSigner,
} from "@backend/BrowserWallet/spawnSigner";
import { useState, useEffect, useSyncExternalStore } from "react";
import styled from "styled-components";
import {
  encodeFunctionData,
  formatEther,
  parseAbi,
  parseEther,
  type Address,
} from "viem";
import { identity, roundWorld } from "@backend/BrowserWallet/tagai";
import { agentOrder } from "@backend/BrowserWallet/orders";
import {
  chain,
  controlId,
  forgetBrowser,
  grantState,
  loadKey,
  localAccount,
  matches,
  rememberBrowser,
  session,
  subscribe,
  switchSession,
} from "@backend/BrowserWallet/session";
import { copyWithNotice } from "../Utils/copyNotice";
import { skillEntryPath } from "../Pages/skillPack";
const Panel = styled.div`
  display: grid;
  gap: 10px;
  padding: 4px 0 14px;
  overflow-wrap: anywhere;

  &[hidden] {
    display: none;
  }

  section {
    display: grid;
    gap: 8px;
    padding: 12px;
    border: 1px solid #485776;
    border-radius: 8px;
    background: #101b33;
  }

  section button,
  section input {
    min-width: 0;
    padding: 6px 8px;
    border: 1px solid #485776;
    border-radius: 6px;
    background: #192540;
    color: #d5e3ff;
  }

  section button:disabled {
    opacity: 0.55;
    cursor: default;
  }

  code,
  small {
    font-size: 12px;
  }

  .gas-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .gas-actions button {
    flex: 1 1 auto;
  }

  form {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  form input {
    flex: 1 0 100%;
    box-sizing: border-box;
  }

  form button {
    flex: 1 1 auto;
  }
`;
type Pair = { token: string; reader: string };
type ProxyStatus = {
  player: Address;
  delegate: Address;
  authorized: boolean;
  balance: bigint;
};
async function relay(pair: Pair | undefined, op: string, args = {}) {
  const r = await fetch("/df-order", {
    method: "POST",
    headers: { Authorization: "Bearer " + (pair?.token ?? "") },
    body: JSON.stringify({ op, reader: pair?.reader, ...args }),
  });
  if (!r.ok) throw Error("请重新配对");
  return r.json();
}
export function RoundControls({ visible }: { visible: boolean }) {
  const [message, notify] = useState("");
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [proxyStatus, setProxyStatus] = useState<ProxyStatus>();
  const [balanceFailed, setBalanceFailed] = useState(false);
  const [gasTransfer, setGasTransfer] = useState<{
    direction: "fund" | "withdraw";
    amount: string;
  }>();
  const [balanceRevision, refreshBalance] = useState(0);
  const current = useSyncExternalStore(subscribe, session);
  const [pair, setPair] = useState<Pair>();
  const player = identity()?.address;
  const active =
    player && current && matches({ player, world: roundWorld }, current)
      ? current
      : undefined;
  const proxy =
    proxyStatus?.player === player &&
    (!active || proxyStatus?.delegate === active.account.address)
      ? proxyStatus
      : undefined;
  const delegate = active?.account.address ?? proxy?.delegate;
  const canUnlock = !active && proxy?.authorized === true;
  const canFund = !!active || proxy?.authorized === true;
  const withdrawing = gasTransfer?.direction === "withdraw";
  const balance = proxy ? formatEther(proxy.balance) : undefined;
  const gasSymbol = chain.chain.nativeCurrency.symbol;
  const gasAmountLabel =
    (withdrawing ? "提现" : "充值") + "金额（" + gasSymbol + "）";
  const gasBalance =
    proxy && balance !== undefined
      ? (proxy.balance > 0n && proxy.balance < 1000000000000n
          ? "<0.000001"
          : balance.replace(/(\.\d{6})\d+$/, "$1")) +
        " " +
        gasSymbol
      : undefined;
  useEffect(() => {
    if (!pair || !active) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    async function next() {
      try {
        const { id, order } = await relay(pair, "next");
        if (id && live) {
          let result;
          try {
            if (
              order.world?.toLowerCase() !== roundWorld.toLowerCase() ||
              order.player?.toLowerCase() !== player?.toLowerCase() ||
              order.chainId !== 31337
            )
              throw Error("玩家或 World 不匹配");
            result = {
              hash: await agentOrder(order, () => live && active === session()),
            };
          } catch (e) {
            result = { error: String(e) };
          }
          await relay(pair, "finish", { id, result });
        }
        if (live) timer = setTimeout(next, 1200);
      } catch {
        if (live) {
          setPair(undefined);
          notify("连接中断，请重新配对");
        }
      }
    }
    void next();
    return () => {
      live = false;
      clearTimeout(timer);
      void relay(pair, "close").catch(() => {});
    };
  }, [pair, active, player]);
  useEffect(() => {
    if (!active) setPair(undefined);
  }, [active]);
  useEffect(() => {
    setProxyStatus(undefined);
    setBalanceFailed(false);
    if (!visible || !player) return;
    const scope = { player, world: roundWorld };
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const address =
          active?.account.address ?? (await loadKey(scope))?.delegate;
        if (!address || !live) return;
        const { authorized, balance } = await grantState(scope, address);
        if (live) {
          setProxyStatus({
            player: scope.player,
            delegate: address,
            authorized,
            balance,
          });
          setBalanceFailed(false);
        }
      } catch {
        if (live) {
          setProxyStatus(undefined);
          setBalanceFailed(true);
        }
      } finally {
        if (live) timer = setTimeout(refresh, 15000);
      }
    }
    void refresh();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [visible, player, active, balanceRevision]);
  useEffect(() => {
    setGasTransfer(undefined);
  }, [visible, delegate, player]);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    notify("处理中…");
    try {
      await action();
      notify("已完成");
    } catch (e) {
      notify(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function withSigner(
    key: string,
    action: (signer: GameSigner) => Promise<void>,
  ) {
    const release = beginAction(key);
    if (!release) throw Error("上一笔操作确认后请重试");
    let signer: GameSigner | undefined;
    try {
      signer = openGameSigner();
      await action(signer);
    } finally {
      signer?.close();
      release();
    }
  }
  async function grant(signer: GameSigner) {
    if (!player || !password) throw Error("请输入本地密码");
    const scope = { player, world: roundWorld };
    const account = await localAccount(scope, password, true);
    setPassword("");
    const now = (await chain.getBlock()).timestamp;
    const init = encodeFunctionData({
      abi: parseAbi(["function authorize(address,uint64)"]),
      functionName: "authorize",
      args: [account.address, now + 604800n],
    });
    await signer.send(
      roundWorld,
      encodeFunctionData({
        abi: parseAbi(["function registerDelegation(address,bytes32,bytes)"]),
        functionName: "registerDelegation",
        args: [account.address, controlId, init],
      }),
    );
    const state = await grantState(scope, account.address);
    if (!state.authorized) throw Error("链上授权未生效");
    if (state.balance < parseEther("0.001"))
      await signer.send(account.address, "0x", parseEther("0.005"));
    const current = { ...scope, account, expires: state.expires };
    await rememberBrowser(current);
    switchSession(current);
  }
  async function unlock() {
    if (!player || !password) throw Error("请输入本地密码");
    const scope = { player, world: roundWorld };
    const account = await localAccount(scope, password);
    const grant = await grantState(scope, account.address);
    if (!grant.authorized) {
      setProxyStatus({
        player,
        delegate: account.address,
        authorized: false,
        balance: grant.balance,
      });
      throw Error("代理授权已失效");
    }
    setPassword("");
    const current = { ...scope, account, expires: grant.expires };
    await rememberBrowser(current);
    switchSession(current);
  }
  async function revoke(signer: GameSigner) {
    if (!active) return;
    await signer.send(
      roundWorld,
      encodeFunctionData({
        abi: parseAbi(["function unregisterDelegation(address)"]),
        functionName: "unregisterDelegation",
        args: [active.account.address],
      }),
    );
    switchSession();
    await forgetBrowser(active);
  }
  async function transferGas() {
    if (busy || !player || !delegate || !gasTransfer) return;
    let value: bigint;
    try {
      value = gasTransferValue(gasTransfer.amount);
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error));
      return;
    }
    if (gasTransfer.direction === "withdraw" && !active && !password) return;
    await run(async () => {
      try {
        if (gasTransfer.direction === "withdraw") {
          await withdrawProxyGas(player, delegate, value, password);
          setPassword("");
        } else {
          await withSigner("fund-gas", async (signer) => {
            const grant = await grantState(
              { player, world: roundWorld },
              delegate,
            );
            if (!grant.authorized)
              throw Error("代理授权已失效，请重新核对代理地址");
            await signer.send(delegate, "0x", value);
          });
        }
        setGasTransfer(undefined);
      } finally {
        refreshBalance((revision) => revision + 1);
      }
    });
  }
  return (
    <Panel hidden={!visible}>
      <section aria-label="代理钱包">
        <strong>代理钱包</strong>
        {delegate && (
          <>
            <code>{delegate}</code>
            <small
              title={
                balance === undefined ? undefined : balance + " " + gasSymbol
              }
            >
              Gas 余额 ·{" "}
              {gasBalance ?? (balanceFailed ? "暂时无法读取" : "读取中…")}
            </small>
            {gasTransfer ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void transferGas();
                }}
              >
                {withdrawing && (
                  <small>
                    转回 TagAI 主钱包 · {player}
                    {!active && " · 请在下方输入本地密码"}
                  </small>
                )}
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={gasAmountLabel}
                  placeholder={gasAmountLabel}
                  value={gasTransfer.amount}
                  disabled={busy}
                  onChange={(event) =>
                    setGasTransfer({
                      direction: gasTransfer.direction,
                      amount: event.target.value,
                    })
                  }
                />
                <OrderButton
                  action={withdrawing ? "withdraw-gas" : "fund-gas"}
                  type="submit"
                  disabled={
                    busy ||
                    !gasTransfer.amount.trim() ||
                    (withdrawing && !active && !password)
                  }
                >
                  {withdrawing ? "确认提现" : "确认充值"}
                </OrderButton>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setGasTransfer(undefined)}
                >
                  取消
                </button>
              </form>
            ) : (
              <div className="gas-actions">
                {canFund && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      setGasTransfer({ direction: "fund", amount: "" })
                    }
                  >
                    充值 Gas
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy || proxy?.balance === 0n}
                  onClick={() =>
                    setGasTransfer({ direction: "withdraw", amount: "" })
                  }
                >
                  提现 Gas
                </button>
              </div>
            )}
          </>
        )}
        {active ? (
          <OrderButton
            action="revoke"
            type="button"
            disabled={busy}
            onClick={() => run(() => withSigner("revoke", revoke))}
          >
            撤销代理授权
          </OrderButton>
        ) : (
          <>
            <input
              type="password"
              aria-label="本地加密密码"
              value={password}
              placeholder="设置或输入本地加密密码"
              onChange={(e) => setPassword(e.target.value)}
            />
            <OrderButton
              action="authorize-proxy"
              type="button"
              disabled={busy || !password}
              onClick={() =>
                run(
                  canUnlock
                    ? unlock
                    : () => withSigner("authorize-proxy", grant),
                )
              }
            >
              {canUnlock ? "解锁代理钱包" : "授权 7 天并补充 0.005 测试币"}
            </OrderButton>
          </>
        )}
      </section>
      {active && (
        <section aria-label="Agent 操作">
          <strong>Agent 操作</strong>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void copyWithNotice(
                new URL(skillEntryPath, location.origin).href,
                "Skill 链接已复制",
              )
            }
          >
            复制 Skill 链接
          </button>
          {pair ? (
            <>
              <small>已配对 · 游戏操作自动签名</small>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  run(() =>
                    navigator.clipboard.writeText(
                      JSON.stringify({
                        endpoint: location.origin + "/df-order",
                        authorization: "Bearer " + pair.token,
                        chainId: 31337,
                        world: roundWorld,
                        player,
                      }),
                    ),
                  )
                }
              >
                复制本机连接凭证
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setPair(undefined)}
              >
                撤销配对
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const grant = await grantState(
                    active,
                    active.account.address,
                  );
                  if (!grant.authorized || session() !== active)
                    throw Error("代理授权已失效");
                  setPair(await relay(undefined, "pair"));
                })
              }
            >
              授权 Agent 自动签名
            </button>
          )}
        </section>
      )}
      {message && <small role="status">{message}</small>}
    </Panel>
  );
}
