import { browserAction, waitForAction } from "@backend/BrowserWallet/history";
import UIEmitter, { UIEmitterEvent } from "../Utils/UIEmitter";
import { beginAction } from "@backend/BrowserWallet/pending";
import { useBrowserPending } from "../Utils/useBrowserMode";
import { useEffect, useState, useSyncExternalStore, useRef } from "react";
import styled from "styled-components";
import { getAddress, parseEther, type Address, type Hex } from "viem";
import {
  chain,
  wallet,
  controlAbi,
  grantState,
  isProxyPaused,
  loadKey,
  rememberBrowser,
  restoreBrowser,
  forgetBrowser,
  localAccount,
  session,
  subscribe,
  switchSession,
  announce,
  getNotice,
  matches,
  unlockedSession,
  type Scope,
} from "@backend/BrowserWallet/session";
import { t } from "../i18n/locale";
import { WalletPanel } from "./WalletPanel";
import { API_BASE_URL } from "../Pages/homeLeaderboard";
import { useUIManager } from "../Utils/AppHooks";
import { DFZIndex } from "../Utils/constants";
import { copyWithNotice } from "@frontend/Utils/copyNotice";

const Card = styled.div`
  display: grid;
  gap: 12px;
  font-size: 14px;
  line-height: 1.55;
  overflow-wrap: anywhere;
  color: #c7dcf2;
  padding: 12px 0;
  strong {
    color: #7af5df;
  }
  input,
  select,
  button {
    width: 100%;
    box-sizing: border-box;
    border-radius: 6px;
    padding: 9px 12px;
    font: inherit;
    color: #eefaff;
    background: #112440;
    border: 1px solid #345170;
  }
  button {
    cursor: pointer;
    background: #163c49;
    color: #9dffee;
  }
  button:disabled {
    opacity: 0.55;
    cursor: wait;
  }
  code {
    font-size: 12px;
    user-select: all;
  }
`;
const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 2147483600;
  display: grid;
  place-items: center;
  background: #040916d9;
  backdrop-filter: blur(8px);
  pointer-events: auto;
  ${Card} {
    width: min(410px, 92vw);
    padding: 25px;
    max-height: 90dvh;
    overflow: auto;
    box-sizing: border-box;
    background: #081329;
    border: 1px solid #376675;
    border-radius: 15px;
    box-shadow: 0 12px 90px #041b32;
  }
  h2 {
    margin: 0;
    color: white;
    font-size: 22px;
  }
`;
// 右上角第一行：授权状态和通知铃铛并排。层级要高于地图浮窗，通知列表才能盖在上面。
export const StatusBar = styled.div`
  position: fixed;
  top: 12px;
  right: 16px;
  z-index: ${DFZIndex.TooltipPopup};
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  pointer-events: none;
  > * {
    pointer-events: auto;
  }
`;
export const StatusStack = styled.div`
  position: fixed;
  top: 12px;
  right: 16px;
  z-index: 6;
  width: min(288px, calc(100vw - 32px));
  max-height: calc(100dvh - 70px);
  body:has([data-guide-panel="planet-details"]) & {
    max-height: min(45dvh, max(164px, 100dvh - 450px));
  }
  display: flex;
  flex-direction: column;
  gap: 8px;
  pointer-events: none;
  > * {
    pointer-events: auto;
  }
  > [data-public-status]:first-child {
    // 上面那一行留给授权按钮和通知铃铛。
    margin-top: 40px;
  }
`;
const Badge = styled.button`
  align-self: flex-end;
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
  cursor: pointer;
  box-sizing: border-box;
  background: linear-gradient(115deg, #0e3038f5, #0b192ff5);
  color: #98ffe6;
  max-width: 100%;
  border: 1px solid #458f8b;
  border-radius: 10px;
  padding: 7px 11px;
  font:
    500 13px/1.4 system-ui,
    sans-serif;
  text-align: left;
  &:hover,
  &:focus-visible {
    border-color: #82f2df;
    background: #113944;
  }
  &::before {
    content: "";
    width: 6px;
    height: 6px;
    flex: none;
    border-radius: 50%;
    background: currentColor;
    box-shadow: 0 0 8px #7effde88;
  }
  &::after {
    content: "";
    width: 6px;
    height: 6px;
    flex: none;
    border: solid currentColor;
    border-width: 1px 1px 0 0;
    transform: rotate(45deg);
  }
  span {
    overflow-wrap: anywhere;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
`;
type Pair = Scope & {
  expires: number;
  delegate?: Address;
  grantUntil: number;
  transaction?: Hex;
};
const link =
  typeof location === "undefined"
    ? null
    : location.hash.match(/^#pair=([a-f0-9]{64})\.([a-f0-9]{64})$/);
async function pairing(body?: object): Promise<Pair> {
  if (!link) throw Error(t("授权链接已失效"));
  const response = await fetch(
    API_BASE_URL +
      "/api/pairing/" +
      (body ? "bind" : "status") +
      "?id=" +
      link[1],
    {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + link[2],
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    },
  );
  if (!response.ok) throw Error(t("授权链接已失效"));
  return response.json();
}
function explain(e: unknown) {
  return e instanceof DOMException && e.name === "OperationError"
    ? t("本地密码错误")
    : e instanceof Error
      ? e.message
      : t("请重试");
}
export function PairBrowser({
  world,
  onEnter,
}: {
  world: string;
  onEnter: () => void;
}) {
  const [open, setOpen] = useState(!!link && location.hash === link[0]);
  const cancelled = useRef(false);
  const [pair, setPair] = useState<Pair>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [days, setDays] = useState(7);
  const [gas, setGas] = useState("0.003");
  const [ready, setReady] = useState(false);
  const [existing, setExisting] = useState(false);
  useEffect(() => {
    if (!open || !link) return;
    let stopped = false;
    cancelled.current = false;
    history.replaceState(
      history.state,
      "",
      location.pathname + location.search,
    );
    void pairing()
      .then(async (p) => {
        if (p.world.toLowerCase() !== world.toLowerCase())
          throw Error(t("游戏世界不匹配"));
        const key = await loadKey(p);
        if (p.delegate && key?.delegate !== p.delegate)
          throw Error(t("代理地址不匹配"));
        if (!stopped) {
          setExisting(!!key);
          setPair(p);
        }
      })
      .catch((e) => setError(explain(e)));
    return () => {
      stopped = true;
      cancelled.current = true;
    };
  }, [open, world]);
  async function bind() {
    if (!pair || !link) return;
    setBusy(true);
    setError("");
    try {
      const account = await localAccount(pair, password, true);
      if (cancelled.current) return;
      setPassword("");
      setExisting(true);
      const grantUntil = Math.floor(Date.now() / 1000) + days * 86400;
      const funding = parseEther(gas).toString();
      if (!pair.delegate) {
        const message = [
          "DF Browser v1",
          56,
          pair.world,
          pair.player,
          link[1],
          account.address.toLowerCase(),
          grantUntil,
          funding,
        ].join("\n");
        const signature = await account.signMessage({ message });
        setPair(
          await pairing({
            delegate: account.address,
            signature,
            grantUntil,
            funding,
          }),
        );
      }
      while (!cancelled.current && Date.now() < pair.expires) {
        const state = await pairing();
        if (state.delegate !== account.address)
          throw Error(t("代理地址不匹配"));
        if (state.transaction) {
          const grant = await grantState(pair, account.address);
          if (
            !cancelled.current &&
            grant.authorized &&
            grant.expires === state.grantUntil
          ) {
            const next = {
              world: pair.world,
              player: pair.player,
              account,
              expires: grant.expires,
            };
            await rememberBrowser(next);
            if (cancelled.current) return;
            switchSession(next);
            setReady(true);
            return;
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 2500));
      }
      throw Error(t("授权链接已失效"));
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  }
  if (!open) return null;
  return (
    <Overlay>
      <Card role="dialog" aria-modal="true">
        <h2>{t("浏览器操作授权")}</h2>
        {pair && (
          <>
            <code>
              {t("主钱包")} · {pair.player}
            </code>
            {pair.delegate && (
              <>
                <code>
                  {t("代理地址")} · {pair.delegate}
                </code>
                <strong>
                  {t("核对码")} · {pair.delegate.slice(-8).toUpperCase()}
                </strong>
              </>
            )}
            {ready ? (
              <button
                onClick={() => {
                  setOpen(false);
                  onEnter();
                }}
              >
                {t("载入游戏进度")}
              </button>
            ) : (
              <>
                <div>
                  {t(
                    "允许调度舰队（含携带神器）、升级、登记和取消垃圾配额、换分及使用神器（含粉红炸弹摧毁星球）。取消自己星球的登记会放弃所有权。新设备会替换旧设备。",
                  )}
                </div>
                {!pair.delegate && (
                  <>
                    <label>
                      {t("授权期限")}
                      <select
                        disabled={busy}
                        value={days}
                        onChange={(e) => setDays(Number(e.target.value))}
                      >
                        {[1, 3, 7].map((d) => (
                          <option key={d} value={d}>
                            {t("{0} 天", d)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {t("请求补充 Gas")}
                      <select
                        disabled={busy}
                        value={gas}
                        onChange={(e) => setGas(e.target.value)}
                      >
                        {["0", "0.001", "0.003", "0.005", "0.01"].map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                      BNB
                    </label>
                  </>
                )}
                {!busy && (
                  <label>
                    {existing ? t("输入本地密码") : t("请设置本地密码")}
                    <input
                      type="password"
                      autoComplete="off"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </label>
                )}
                <button
                  disabled={busy || !password}
                  onClick={() => void bind()}
                >
                  {busy
                    ? t("请向 Agent 确认核对码和金额")
                    : t("确认并请求授权")}
                </button>
              </>
            )}
          </>
        )}
        {error && <div role="alert">{error}</div>}
        <button onClick={() => setOpen(false)}>{t("关闭")}</button>
      </Card>
    </Overlay>
  );
}

export function WalletStatus() {
  const message = useSyncExternalStore(subscribe, getNotice);
  const s = useSyncExternalStore(subscribe, unlockedSession);
  const paused = useSyncExternalStore(subscribe, isProxyPaused);
  const ui = useUIManager();
  useEffect(() => {
    const player = ui.getAccount();
    const world = ui.getContractAddress();
    if (!player) return;
    const scope = { player: getAddress(player), world: getAddress(world) };
    const current = unlockedSession();
    if (current && matches(current, scope)) return;
    if (current) switchSession();
    let cancelled = false;
    void restoreBrowser(scope)
      .then((next) => {
        if (!cancelled && next && !unlockedSession()) switchSession(next);
      })
      .catch(() => {
        if (!cancelled && !unlockedSession()) announce(t("请重新解锁"));
      });
    return () => {
      cancelled = true;
    };
  }, [ui]);
  const [shown, setShown] = useState("");
  useEffect(() => {
    setShown(message);
    const timer = setTimeout(() => setShown(""), 8000);
    return () => clearTimeout(timer);
  }, [message]);
  useEffect(() => {
    if (!s) return;
    if (
      ui.getAccount()?.toLowerCase() !== s.player.toLowerCase() ||
      ui.getContractAddress().toLowerCase() !== s.world.toLowerCase()
    ) {
      switchSession();
      return;
    }
    const check = async () => {
      try {
        const grant = await grantState(s, s.account.address);
        if (unlockedSession() !== s) return;
        if (!grant.authorized) {
          switchSession();
          await forgetBrowser(s);
          announce(t("授权已失效"));
        } else if (!isProxyPaused() && grant.balance < parseEther("0.00005"))
          announce(t("Gas 不足"));
      } catch {
        if (unlockedSession() === s) announce(t("暂时无法读取"));
      }
    };
    void check();
    const timer = setInterval(check, 30000);
    return () => clearInterval(timer);
  }, [s, ui]);
  const label = paused ? t("代理钱包已暂停") : shown || t("浏览器已授权");
  return shown || s ? (
    <Badge
      type="button"
      title={`${label} · ${t("钱包与授权")}`}
      aria-label={`${label} · ${t("钱包与授权")}`}
      onClick={() =>
        UIEmitter.getInstance().emit(UIEmitterEvent.OpenWalletSettings)
      }
    >
      <span role="status">{label}</span>
    </Badge>
  ) : null;
}

export function WalletSettings() {
  const ui = useUIManager();
  const player = ui.getAccount();
  const world = ui.getContractAddress();
  if (!player) return null;
  return (
    <WalletDetails
      key={player + world}
      scope={{ player: getAddress(player), world: getAddress(world) }}
    />
  );
}
function WalletDetails({ scope }: { scope: Scope }) {
  const active = useSyncExternalStore(subscribe, session);
  const pending = useBrowserPending();
  const enabled = active && matches(scope, active);
  const [password, setPassword] = useState("");
  const [delegate, setDelegate] = useState<Address>();
  const [info, setInfo] = useState<Awaited<ReturnType<typeof grantState>>>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stale = false;
    setLoading(true);
    setFailed(false);
    setInfo(undefined);
    setError("");
    void loadKey(scope)
      .then(async (key) => {
        if (stale) return;
        setDelegate(key?.delegate);
        if (!key) return;
        const state = await grantState(scope, key.delegate);
        if (!stale) setInfo(state);
      })
      .catch((e) => {
        if (!stale) {
          setFailed(true);
          setError(explain(e));
        }
      })
      .finally(() => {
        if (!stale) setLoading(false);
      });
    return () => {
      stale = true;
    };
  }, [scope.player, scope.world, enabled, retry]);
  async function useAgentMode() {
    setBusy(true);
    setError("");
    try {
      await forgetBrowser(scope);
      if (session() === active) switchSession();
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  }
  async function unlock(revoke = false) {
    const release = revoke ? beginAction("revoke") : undefined;
    if (revoke && !release) return;
    setBusy(true);
    setError("");
    try {
      const account = enabled
        ? active.account
        : await localAccount(scope, password);
      setPassword("");
      const state = await grantState(scope, account.address);
      if (!state.authorized) throw Error(t("授权已失效"));
      if (revoke) {
        const { request } = await chain.simulateContract({
          address: state.control,
          abi: controlAbi,
          functionName: "revoke",
          args: [scope.player],
          account,
        });
        const hash = await wallet.writeContract(request);
        const receipt = await waitForAction(
          scope,
          browserAction("revoke", hash),
        );
        if (receipt.status !== "success") throw Error(t("交易未成功"));
        switchSession();
        await forgetBrowser(scope);
        setInfo(await grantState(scope, account.address));
      } else {
        const next = { ...scope, account, expires: state.expires };
        await rememberBrowser(next);
        switchSession(next);
      }
    } catch (e) {
      setError(explain(e));
    } finally {
      release?.();
      setBusy(false);
    }
  }
  const prompt = (action: string) => {
    setError("");
    void copyWithNotice(
      [action, "BSC", scope.world, scope.player, delegate]
        .filter(Boolean)
        .join(" "),
      t("已复制，请发给 Agent"),
    );
  };
  return (
    <WalletPanel
      player={scope.player}
      delegate={delegate}
      info={info}
      enabled={!!enabled}
      loading={loading}
      failed={failed}
      busy={busy || !!pending}
      revoking={pending === "revoke"}
      feedback={error}
      password={password}
      onPassword={setPassword}
      onUnlock={() => void unlock()}
      onRevoke={() => void unlock(true)}
      onAgent={() => void useAgentMode()}
      onRequest={prompt}
      onCopy={(address) => {
        setError("");
        void copyWithNotice(address, t("地址已复制"));
      }}
      onRetry={() => setRetry((n) => n + 1)}
    />
  );
}
