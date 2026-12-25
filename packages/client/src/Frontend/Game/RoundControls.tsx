import { t } from "@frontend/i18n/locale";
import { beginAction, pendingAction } from "@backend/BrowserWallet/pending";
import { usePendingOrder } from "../Utils/useBrowserMode";
import { OrderButton } from "../Components/OrderSpinner";
import { RetiredProxies } from "../Components/RetiredProxies";
import {
  gasTransferValue,
  withdrawProxyGas,
} from "@backend/BrowserWallet/proxyGas";
import {
  openGameSigner,
  type GameSigner,
} from "@backend/BrowserWallet/spawnSigner";
import { useState, useEffect, useRef, useSyncExternalStore } from "react";
import styled from "styled-components";
import { formatEther, type Address } from "viem";
import { identity, roundWorld } from "@backend/BrowserWallet/tagai";
import { agentOrder } from "@backend/BrowserWallet/orders";
import {
  bindProxyBurner,
  chain,
  forgetAgentPair,
  forgetBrowser,
  grantState,
  isProxyPaused,
  loadAgentPair,
  loadKey,
  localAccount,
  matches,
  rememberAgentPair,
  rememberBrowser,
  replaceProxyBurner,
  revokeProxyBurner,
  session,
  setProxyPaused,
  subscribe,
  switchSession,
  unlockedSession,
  type AgentPair,
  type Session,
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
const PairExpiryNotice = styled.small`
  font-size: 11px;
  color: #ff9a9a;
`;

type PairCredential = Pick<AgentPair, "token" | "reader" | "expiresAt">;
type ProxyStatus = {
  player: Address;
  delegate: Address;
  authorized: boolean;
  balance: bigint;
};
class RelayError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function relay(
  pair: PairCredential | undefined,
  op: string,
  args = {},
  keepalive = false,
) {
  const r = await fetch("/df-order", {
    method: "POST",
    headers: { Authorization: "Bearer " + (pair?.token ?? "") },
    body: JSON.stringify({ op, reader: pair?.reader, ...args }),
    keepalive,
  });
  const result = await r.json();
  if (!r.ok)
    throw new RelayError(r.status, t(result.error ?? "本机连接暂不可用"));
  return result;
}
export function RoundControls({ visible }: { visible: boolean }) {
  const [message, notify] = useState("");
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  // 有值表示正在填写更换代理的新密码。
  const [newPassword, setNewPassword] = useState<string>();
  const [proxyStatus, setProxyStatus] = useState<ProxyStatus>();
  const [balanceFailed, setBalanceFailed] = useState(false);
  const [gasTransfer, setGasTransfer] = useState<{
    direction: "fund" | "withdraw";
    amount: string;
  }>();
  const [balanceRevision, refreshBalance] = useState(0);
  const current = useSyncExternalStore(subscribe, unlockedSession);
  const paused = useSyncExternalStore(subscribe, isProxyPaused);
  const pending = usePendingOrder();
  const revokedToken = useRef<string | undefined>(undefined);
  const [pairState, setPairState] = useState<{
    session: Session;
    pair?: AgentPair;
  }>();
  const player = identity()?.address;
  const active =
    player && current && matches({ player, world: roundWorld }, current)
      ? current
      : undefined;
  useEffect(() => {
    setProxyPaused(false);
  }, [player]);
  const pairLoaded = !!active && pairState?.session === active;
  const pair = pairLoaded ? pairState?.pair : undefined;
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
  const gasAmountLabel = withdrawing
    ? t("提现金额（{0}）", gasSymbol)
    : t("充值金额（{0}）", gasSymbol);
  const gasBalance =
    proxy && balance !== undefined
      ? (proxy.balance > 0n && proxy.balance < 1000000000000n
          ? "<0.000001"
          : balance.replace(/(\.\d{6})\d+$/, "$1")) +
        " " +
        gasSymbol
      : undefined;
  useEffect(() => {
    if (!active) return;
    let current = true;
    void loadAgentPair(active)
      .then(async (saved) => {
        if (!current) return;
        if (
          saved &&
          (saved.expiresAt <= Date.now() ||
            saved.delegate !== active.account.address ||
            saved.grantExpires !== active.expires)
        ) {
          await forgetAgentPair(active, saved.token);
          saved = undefined;
        }
        if (current) setPairState({ session: active, pair: saved });
      })
      .catch(() => {
        if (current) notify(t("无法读取本机连接凭证"));
      });
    return () => {
      current = false;
    };
  }, [active]);
  useEffect(() => {
    if (!pair || !active || paused) return;
    const credential = pair;
    const scope = active;
    let lease = crypto.randomUUID();
    let live = true;
    let pageOpen = true;
    let timer: ReturnType<typeof setTimeout>;
    const connected = () => live && pageOpen && scope === session();
    const canSign = () =>
      connected() &&
      Date.now() < credential.expiresAt &&
      revokedToken.current !== credential.token;
    const stopExpiredPair = () => {
      if (!live) return;
      live = false;
      void forgetAgentPair(scope, credential.token).catch(() => {});
      if (scope === session()) {
        setPairState((state) =>
          state?.pair?.token === credential.token ? { session: scope } : state,
        );
        notify(t("Agent 授权已过期或撤销"));
      }
    };
    const onRelayError = (error: unknown) => {
      if (error instanceof RelayError && error.status === 410)
        stopExpiredPair();
    };
    const disconnect = () => {
      pageOpen = false;
      void relay(credential, "disconnect", { lease }, true).catch(() => {});
    };
    const resume = () => {
      if (pageOpen) return;
      lease = crypto.randomUUID();
      pageOpen = true;
    };
    async function next() {
      try {
        if (!connected()) return;
        if (Date.now() >= credential.expiresAt) {
          stopExpiredPair();
          return;
        }
        if (!canSign()) return;
        const requestLease = lease;
        const valid = () => canSign() && lease === requestLease;
        const { id, order } = await relay(credential, "next", {
          lease: requestLease,
        });
        if (id && valid()) {
          let result;
          try {
            if (
              order.world?.toLowerCase() !== roundWorld.toLowerCase() ||
              order.player?.toLowerCase() !== player?.toLowerCase() ||
              order.chainId !== 31337
            )
              throw Error(t("玩家或 World 不匹配"));
            result = { hash: await agentOrder(order, valid) };
          } catch (error) {
            result = { error: String(error) };
          }
          await relay(credential, "finish", {
            lease: requestLease,
            id,
            result,
          });
        }
      } catch (error) {
        onRelayError(error);
      } finally {
        if (live) timer = setTimeout(next, 1200);
      }
    }
    const heartbeat = setInterval(() => {
      if (canSign())
        void relay(credential, "ping", { lease }).catch(onRelayError);
    }, 5000);
    window.addEventListener("pagehide", disconnect);
    window.addEventListener("pageshow", resume);
    void next();
    return () => {
      live = false;
      clearTimeout(timer);
      clearInterval(heartbeat);
      window.removeEventListener("pagehide", disconnect);
      window.removeEventListener("pageshow", resume);
      disconnect();
    };
  }, [pair, active, player, paused]);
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
    setNewPassword(undefined);
  }, [visible, delegate, player]);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    notify(t("处理中…"));
    try {
      await action();
      notify(t("已完成"));
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  async function withSigner(
    key: string,
    action: (signer: GameSigner) => Promise<void>,
  ) {
    const release = beginAction(key);
    if (!release) throw Error(t("上一笔操作确认后请重试"));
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
    if (!player || !password) throw Error(t("请输入本地密码"));
    const scope = { player, world: roundWorld };
    const account = await localAccount(scope, password, true);
    setPassword("");
    // 代理先同意，主钱包再把 burner 改成代理。之后游戏操作都由这个 burner 签名。
    const state = await bindProxyBurner(scope, account, signer);
    const current = { ...scope, account, expires: state.expires };
    await rememberBrowser(current);
    switchSession(current);
  }
  /** 换成新的代理地址。锁定状态也能用，因为只需要主钱包签名。 */
  async function replaceProxy(signer: GameSigner) {
    if (!player || !newPassword) throw Error(t("请设置本地密码"));
    const scope = { player, world: roundWorld };
    const account = await replaceProxyBurner(scope, newPassword, signer);
    setNewPassword(undefined);
    // 旧代理的 Agent 凭证一并作废，新代理需要重新授权。
    const oldPair = await loadAgentPair(scope).catch(() => undefined);
    if (oldPair) {
      revokedToken.current = oldPair.token;
      await relay(oldPair, "close").catch(() => {});
      await forgetAgentPair(scope, oldPair.token).catch(() => {});
    }
    const { expires } = await grantState(scope, account.address);
    const next = { ...scope, account, expires };
    await rememberBrowser(next);
    switchSession(next);
  }
  async function unlock() {
    if (!player || !password) throw Error(t("请输入本地密码"));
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
      throw Error(t("代理授权已失效"));
    }
    setPassword("");
    const current = { ...scope, account, expires: grant.expires };
    await rememberBrowser(current);
    switchSession(current);
  }
  async function revoke(signer: GameSigner) {
    if (!active) return;
    await revokeProxyBurner(active, signer);
    switchSession();
    await forgetBrowser(active);
    if (pair) await revokeAgentPair(active, pair).catch(() => {});
  }
  async function revokeAgentPair(scope: Session, credential: AgentPair) {
    revokedToken.current = credential.token;
    try {
      await relay(credential, "close");
    } catch (error) {
      if (!(error instanceof RelayError && error.status === 410)) {
        revokedToken.current = undefined;
        throw error;
      }
    }
    setPairState((state) =>
      state?.pair?.token === credential.token ? { session: scope } : state,
    );
    await forgetAgentPair(scope, credential.token);
  }
  async function authorizeAgent() {
    if (!active || !pairLoaded) return;
    const grant = await grantState(active, active.account.address);
    const { timestamp } = await chain.getBlock();
    const remainingMs = grant.expires
      ? (grant.expires - Number(timestamp)) * 1000
      : 7 * 24 * 3600 * 1000;
    if (
      !grant.authorized ||
      active !== session() ||
      (grant.expires !== 0 && grant.expires !== active.expires) ||
      remainingMs <= 0
    )
      throw Error(t("代理授权已失效"));
    const credential: PairCredential = await relay(undefined, "pair", {
      chainId: 31337,
      world: active.world,
      player: active.player,
      expiresAt: Date.now() + remainingMs,
    });
    const saved: AgentPair = {
      ...credential,
      delegate: active.account.address,
      grantExpires: active.expires,
    };
    try {
      if (session() !== active) throw Error(t("当前代理钱包已变化，请重试"));
      await rememberAgentPair(active, saved);
    } catch (error) {
      await relay(credential, "close").catch(() => {});
      throw error;
    }
    if (session() === active) setPairState({ session: active, pair: saved });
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
    if (
      gasTransfer.direction === "withdraw" &&
      (paused || (!active && !password))
    )
      return;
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
              throw Error(t("代理授权已失效，请重新核对代理地址"));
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
      <section aria-label={t("代理钱包")}>
        <strong>{t("代理钱包")}</strong>
        {delegate && (
          <>
            <code>{delegate}</code>
            <small
              title={
                balance === undefined ? undefined : balance + " " + gasSymbol
              }
            >
              {t("Gas 余额")} ·{" "}
              {gasBalance ?? (balanceFailed ? t("暂时无法读取") : t("读取中…"))}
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
                    {t("转回 TagAI 主钱包 · {0}", player)}
                    {!active && " · " + t("请在下方输入本地密码")}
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
                    (withdrawing && (paused || (!active && !password)))
                  }
                >
                  {withdrawing ? t("确认提现") : t("确认充值")}
                </OrderButton>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setGasTransfer(undefined)}
                >
                  {t("取消")}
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
                    {t("充值 Gas")}
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy || paused || proxy?.balance === 0n}
                  onClick={() =>
                    setGasTransfer({ direction: "withdraw", amount: "" })
                  }
                >
                  {t("提现 Gas")}
                </button>
              </div>
            )}
          </>
        )}
        {active ? (
          <>
            <button
              type="button"
              disabled={busy || !!pending}
              onClick={() => {
                if (pendingAction()) return;
                setGasTransfer(undefined);
                setProxyPaused(!paused);
              }}
            >
              {paused ? t("恢复使用代理") : t("暂停使用代理")}
            </button>
            {paused && (
              <small role="status">
                {t(
                  "此页面已切换为主钱包。链上授权保留，重新打开游戏会恢复使用代理。",
                )}
              </small>
            )}
            <OrderButton
              action="revoke"
              type="button"
              disabled={busy}
              onClick={() => run(() => withSigner("revoke", revoke))}
            >
              {t("撤销代理授权")}
            </OrderButton>
          </>
        ) : (
          <>
            <input
              type="password"
              aria-label={t("本地加密密码")}
              value={password}
              placeholder={t("设置或输入本地加密密码")}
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
              {canUnlock
                ? t("解锁代理钱包")
                : t("绑定代理钱包并补充 0.005 测试币")}
            </OrderButton>
          </>
        )}
        {delegate &&
          (newPassword === undefined ? (
            <button
              type="button"
              disabled={busy || !!pending}
              onClick={() => setNewPassword("")}
            >
              {t("更换代理钱包")}
            </button>
          ) : (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (newPassword && !busy)
                  void run(() => withSigner("replace-proxy", replaceProxy));
              }}
            >
              <small>
                {t(
                  "生成新的代理地址，由主钱包确认并补充 Gas，不需要旧密码。更换只影响本局和之后的新局。之前未结束的局仍使用旧地址，怀疑泄露时请分别进入更换。",
                )}
              </small>
              <input
                type="password"
                autoComplete="off"
                aria-label={t("新代理的本地密码")}
                placeholder={t("新代理的本地密码")}
                value={newPassword}
                disabled={busy}
                onChange={(event) => setNewPassword(event.target.value)}
              />
              <OrderButton
                action="replace-proxy"
                type="submit"
                disabled={busy || !newPassword}
              >
                {t("确认更换")}
              </OrderButton>
              <button
                type="button"
                disabled={busy}
                onClick={() => setNewPassword(undefined)}
              >
                {t("取消")}
              </button>
            </form>
          ))}
      </section>
      {player && <RetiredProxies player={player} current={delegate} />}
      {active && !paused && (
        <section aria-label={t("Agent 操作")}>
          <strong>{t("Agent 操作")}</strong>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void copyWithNotice(
                new URL(skillEntryPath, location.origin).href,
                t("Skill 链接已复制"),
              )
            }
          >
            {t("复制 Skill 链接")}
          </button>
          {pair ? (
            <>
              <small>{t("已配对 · 游戏操作自动签名")}</small>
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
                {t("复制本机连接凭证")}
              </button>
              <PairExpiryNotice>
                {t(
                  "重新打开同一局游戏后，Agent 可继续使用此凭证。配对过期或撤销后需重新配对。",
                )}
              </PairExpiryNotice>
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(() => revokeAgentPair(active, pair))}
              >
                {t("撤销配对")}
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={busy || !pairLoaded}
              onClick={() => void run(authorizeAgent)}
            >
              {t("授权 Agent 自动签名")}
            </button>
          )}
        </section>
      )}
      {message && <small role="status">{message}</small>}
    </Panel>
  );
}
