import { useState, useEffect, useSyncExternalStore } from "react";
import styled from "styled-components";
import { encodeFunctionData, parseAbi, parseEther } from "viem";
import {
  identity,
  localSend,
  setCopyMode,
  copyMode,
  roundWorld,
  subscribeMode,
} from "@backend/BrowserWallet/tagai";
import { agentOrder } from "@backend/BrowserWallet/orders";
import {
  chain,
  controlId,
  forgetBrowser,
  grantState,
  localAccount,
  rememberBrowser,
  session,
  subscribe,
  switchSession,
} from "@backend/BrowserWallet/session";
import { GameToolbarButton as Button } from "../Components/GameToolbarButton";
const Panel = styled.div`
  position: absolute;
  top: 42px;
  left: 0;
  background: #081626f7;
  color: #d6eeff;
  border: 1px solid #32536d;
  border-radius: 9px;
  display: grid;
  gap: 10px;
  padding: 16px;
  width: min(340px, 87vw);
  font: 14px/1.45 system-ui;
  overflow-wrap: anywhere;
  max-height: 74vh;
  overflow: auto;
  button,
  input {
    padding: 7px;
    background: #132f45;
    border: 1px solid #3d657f;
    color: #dff8ff;
    border-radius: 4px;
    cursor: pointer;
  }
  button:hover {
    background: #1f4966;
  }
`;
type Pair = { token: string; reader: string };
async function relay(pair: Pair | undefined, op: string, args = {}) {
  const r = await fetch("/df-order", {
    method: "POST",
    headers: { Authorization: "Bearer " + (pair?.token ?? "") },
    body: JSON.stringify({ op, reader: pair?.reader, ...args }),
  });
  if (!r.ok) throw Error("请重新配对");
  return r.json();
}
export function RoundControls() {
  const [panel, show] = useState("");
  const [message, notify] = useState("");
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  const active = useSyncExternalStore(subscribe, session);
  const copying = useSyncExternalStore(subscribeMode, () => copyMode);
  const [pair, setPair] = useState<Pair>();
  const player = identity()?.address;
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
  async function grant() {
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
    await localSend(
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
      await localSend(account.address, "0x", parseEther("0.005"));
    const current = { ...scope, account, expires: state.expires };
    await rememberBrowser(current);
    switchSession(current);
    setCopyMode(false);
  }
  async function revoke() {
    if (!active) return;
    await localSend(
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
  return (
    <>
      {["代理钱包", "Agent"].map((name) => (
        <Button
          key={name}
          onClick={() => {
            show(panel === name ? "" : name);
            notify("");
            setPassword("");
          }}
        >
          {name}
          {name === "代理钱包" && active
            ? " ✓"
            : name === "Agent" && copying
              ? " · 复制"
              : ""}
        </Button>
      ))}
      {panel && (
        <Panel
          onMouseDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <strong>{panel} · 本地测试局</strong>
          {panel === "代理钱包" && (
            <>
              <span>
                {active
                  ? "浏览器代理已授权"
                  : "当前使用 TagAI 绑定地址 · Anvil 模拟交易"}
              </span>
              {active ? (
                <>
                  <span>{active.account.address}</span>
                  <button disabled={busy} onClick={() => run(revoke)}>
                    撤销代理授权
                  </button>
                </>
              ) : (
                <>
                  <input
                    type="password"
                    value={password}
                    placeholder="设置或输入本地加密密码"
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button disabled={busy} onClick={() => run(grant)}>
                    授权 7 天并补充 0.005 测试币
                  </button>
                </>
              )}
            </>
          )}
          {panel === "Agent" && (
            <>
              <button onClick={() => setCopyMode(!copying)}>
                {copying ? "切回手动操作" : "切换到复制指令"}
              </button>
              {!active ? (
                <span>自动代签需先开通代理钱包。</span>
              ) : pair ? (
                <>
                  <span>已配对 · 游戏操作自动签名</span>
                  <button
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
                  <button onClick={() => setPair(undefined)}>撤销配对</button>
                </>
              ) : (
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => setPair(await relay(undefined, "pair")))
                  }
                >
                  授权 Agent 自动签名
                </button>
              )}
            </>
          )}
          {message && <small>{message}</small>}
          <button onClick={() => show("")}>关闭</button>
        </Panel>
      )}
    </>
  );
}
