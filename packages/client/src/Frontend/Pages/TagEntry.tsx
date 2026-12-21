import { SpawnMap, inRing } from "./SpawnMap";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styled from "styled-components";
import { identity, login, roundWorld } from "@backend/BrowserWallet/tagai";
import {
  folder,
  explore,
  spawnAt,
  type GameFolder,
} from "@backend/Save/BrowserRound";
import type { Chunk, WorldLocation } from "@df/types";

const Box = styled.div`
  display: grid;
  gap: 10px;
  color: #e6f9ff;
  justify-items: center;
  font: 14px system-ui;
  text-align: center;
  button,
  select {
    cursor: pointer;
    background: #102539;
    color: #cdf6ff;
    border: 1px solid #508ca4;
    padding: 9px 17px;
    border-radius: 6px;
  }
  button:disabled {
    opacity: 0.58;
    cursor: wait;
  }
  button.primary {
    color: #061928;
    background: #8ee6ff;
    font-weight: bold;
    font-size: 17px;
    min-width: 210px;
    padding: 13px 25px;
  }
  small {
    color: #acc8d6;
  }
`;
const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 20000;
  background: #020713cf;
  display: grid;
  place-items: center;
  overscroll-behavior: contain;
  > section {
    box-sizing: border-box;
    width: min(96vw, 1440px);
    height: 94dvh;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 290px;
    align-items: center;
    gap: 22px;
    padding: 18px;
    border-radius: 16px;
    background: #091622;
    border: 1px solid #356079;
    overflow: auto;
  }
  h2 {
    font-size: 22px;
    margin: 0 0 8px;
  }
  aside {
    display: grid;
    gap: 10px;
    width: 100%;
    text-align: left;
  }
  aside label {
    display: flex;
    align-items: center;
    gap: 10px;
    color: #91e6fb;
    font: 15px monospace;
  }
  input {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    font: 16px monospace;
    color: white;
    background: #04121e;
    border: 1px solid #41617b;
    border-radius: 6px;
    padding: 10px;
  }
  aside small {
    font-size: 13px;
    line-height: 1.6;
  }
  aside [role="alert"] {
    color: #ffb89d;
  }
  @media (max-width: 820px) {
    > section {
      width: 100vw;
      height: 100dvh;
      border: none;
      border-radius: 0;
      grid-template-columns: 100%;
      grid-template-rows: max(49dvh, 320px) auto;
      gap: 12px;
      padding: 10px;
      align-items: start;
    }
    aside {
      grid-template-columns: 1fr 1fr;
    }
    aside small {
      grid-column: 1/-1;
    }
    h2 {
      font-size: 18px;
      margin: 0;
    }
  }
`;
export function TagEntry({
  ready,
  enter,
}: {
  ready: boolean;
  enter: (game: GameFolder) => void;
}) {
  const user = identity();
  const [game, setGame] = useState<GameFolder>();
  const [point, setPoint] = useState({ x: 81000, y: 0 });
  const [fields, setFields] = useState({ x: "81000", y: "0" });
  const [areas, setAreas] = useState<Chunk["chunkFootprint"][]>([]);
  const [scanned, setScanned] = useState(0);
  const [paused, setPaused] = useState(false);
  function resetProgress() {
    setAreas([]);
    setScanned(0);
    setPaused(false);
    setMessage("");
  }
  function selectPoint(coords: typeof point) {
    resetProgress();
    setFields({ x: String(coords.x), y: String(coords.y) });
    setPoint(coords);
    setCandidate(undefined);
  }
  const [candidate, setCandidate] = useState<WorldLocation>();
  const [cores, setCores] = useState<number>(
    () => JSON.parse(localStorage.getItem("df.exploration") || "{}").cores ?? 4,
  );
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState(false);
  const [message, setMessage] = useState("");
  const tried = useRef(sessionStorage.getItem("df.lobby") === roundWorld);
  function failed(e: unknown) {
    setMessage(e instanceof Error ? e.message : String(e));
    setSearch(false);
    setBusy(false);
  }
  async function open(pick: boolean) {
    if (!user) return;
    sessionStorage.removeItem("df.lobby");
    setBusy(true);
    try {
      const data = await folder(user.address, pick);
      if (data?.home) enter(data);
      else if (data) {
        setGame(data);
        if (data.candidate) selectPoint(data.candidate.coords);
        setCandidate(data.candidate);
        setMessage("");
      }
    } catch (e) {
      if (
        !(
          e instanceof DOMException &&
          ["AbortError", "NotFoundError"].includes(e.name)
        )
      )
        failed(e);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (ready && user && !tried.current) {
      tried.current = true;
      void open(false);
    }
  }, [ready, user?.address]);
  useEffect(() => {
    if (!game || !search) return;
    const previous = scanned;
    let active = true;
    const stop = explore(
      game,
      point,
      cores,
      "螺旋探索",
      (n, area, home) => {
        if (!active) return;
        setScanned(previous + n);
        setAreas((list) => [...list.slice(-255), area]);
        if (home) {
          setCandidate(home);
          setSearch(false);
        }
      },
      (error) => {
        if (active) failed(error);
      },
    );
    return () => {
      active = false;
      stop();
    };
  }, [game, point, cores, search]);
  async function confirm() {
    if (!user || !game || !candidate) return;
    setBusy(true);
    try {
      await spawnAt(user.address, game.dir, candidate, setMessage);
      enter({ dir: game.dir, round: game.round, home: candidate });
    } catch (e) {
      failed(e);
    }
  }
  if (!user)
    return (
      <Box>
        <button className="primary" onClick={() => login().catch(failed)}>
          TagAI 登录
        </button>
        <small>本地测试局 · 交易由 Anvil 模拟</small>
        {message}
      </Box>
    );
  return (
    <Box>
      <strong>
        {user.name} · {user.address.slice(0, 6)}…{user.address.slice(-4)}
      </strong>
      <button
        className="primary"
        disabled={!ready || busy}
        onClick={() => open(true)}
      >
        {!ready ? "同步游戏中" : busy ? "正在读取" : "初次游玩 / 选择存档目录"}
      </button>
      <small>本地测试局 · 交易由 Anvil 模拟</small>
      <button
        onClick={() => {
          sessionStorage.removeItem("df.tagai");
          sessionStorage.removeItem("df.lobby");
          location.reload();
        }}
      >
        退出登录
      </button>
      {!game && message}
      {game &&
        createPortal(
          <Overlay>
            <section role="dialog" aria-modal="true" aria-label="选择出生区域">
              <SpawnMap
                searching={search}
                areas={areas}
                point={point}
                candidate={candidate?.coords}
                disabled={busy || search}
                select={selectPoint}
              />
              <Box>
                <h2>
                  {search
                    ? "正在搜索出生星球"
                    : paused
                      ? "搜索已暂停"
                      : candidate
                        ? "已找到出生星球"
                        : "选择出生区域"}
                </h2>
                <aside>
                  <small>
                    {search
                      ? "青色网格表示已搜索区域。请保持页面打开，找到星球后将自动暂停。"
                      : "点击青色星云环，或输入搜索起点。点击「定位」可放大查看附近坐标。"}
                  </small>
                  {(["x", "y"] as const).map((axis) => (
                    <label key={axis}>
                      {axis.toUpperCase()}
                      <input
                        type="number"
                        step="1"
                        aria-label={axis.toUpperCase() + " 坐标"}
                        value={fields[axis]}
                        disabled={busy || search}
                        onChange={(event) => {
                          const value = event.target.value;
                          setFields({ ...fields, [axis]: value });
                          setPoint({
                            ...point,
                            [axis]: event.target.valueAsNumber,
                          });
                          setCandidate(undefined);
                          resetProgress();
                        }}
                      />
                    </label>
                  ))}
                  {inRing(point) ? (
                    <small>
                      距宇宙中心 {Math.hypot(point.x, point.y).toFixed(1)} ·
                      可搜索
                    </small>
                  ) : (
                    <small role="alert">
                      请填写整数坐标，距中心须大于 75,000 且小于 87,500。
                    </small>
                  )}
                </aside>
                <select
                  disabled={busy || search}
                  value={cores}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    setCores(n);
                    localStorage.setItem(
                      "df.exploration",
                      JSON.stringify({
                        ...JSON.parse(
                          localStorage.getItem("df.exploration") || "{}",
                        ),
                        cores: n,
                      }),
                    );
                  }}
                >
                  {[1, 2, 4, 8].map((n) => (
                    <option key={n} value={n}>
                      {n} 核
                    </option>
                  ))}
                </select>
                {candidate && (
                  <strong>
                    候选出生星球 · {candidate.coords.x}, {candidate.coords.y}
                  </strong>
                )}
                {(search || paused || scanned > 0) && (
                  <strong
                    style={{
                      color: "#82eee3",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {scanned
                      ? "已搜索 " + scanned.toLocaleString() + " 个坐标"
                      : search
                        ? "正在启动探索线程…"
                        : "已暂停"}
                  </strong>
                )}
                <span role="status">{message}</span>
                {candidate && (
                  <button className="primary" disabled={busy} onClick={confirm}>
                    确认出生
                  </button>
                )}
                <button
                  className={candidate ? undefined : "primary"}
                  disabled={busy || !inRing(point)}
                  onClick={() => {
                    setCandidate(undefined);
                    setMessage("");
                    setPaused(search);
                    setSearch(!search);
                  }}
                >
                  {search
                    ? "暂停搜索"
                    : candidate || paused
                      ? "继续搜索"
                      : "搜索出生星球"}
                </button>
                <button
                  disabled={busy}
                  onClick={() => {
                    if (
                      search &&
                      !window.confirm(
                        "正在搜索出生星球，返回首页会暂停搜索。确定返回吗？",
                      )
                    )
                      return;
                    setSearch(false);
                    resetProgress();
                    setGame(undefined);
                    setMessage("");
                  }}
                >
                  {search ? "暂停并返回首页" : "返回首页"}
                </button>
              </Box>
            </section>
          </Overlay>,
          document.body,
        )}
    </Box>
  );
}
