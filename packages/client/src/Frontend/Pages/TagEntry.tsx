import { beginAction } from "@backend/BrowserWallet/pending";
import { usePendingOrder } from "../Utils/useBrowserMode";
import { OrderSpinner } from "../Components/OrderSpinner";
import { SpawnMap, inRing } from "./SpawnMap";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styled, { css } from "styled-components";
import { GameToolbarButton } from "@frontend/Components/GameToolbarButton";
import { mapPanel, PlanetSection } from "@frontend/Styles/mapPanel";
import {
  identity,
  login,
  refreshTagAIProfile,
} from "@backend/BrowserWallet/tagai";
import { openSpawnSigner } from "@backend/BrowserWallet/spawnSigner";
import {
  folder,
  explore,
  savedRoundDirectory,
  spawnAt,
  type GameFolder,
  type RoundDirectory,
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
  display: grid;
  place-items: center;
  overflow: auto;
  overscroll-behavior: contain;
  background:
    linear-gradient(135deg, #06091bc2, #090e27aa 60%, #050819e0),
    #060a18 url("/cosmos-2048.webp") center / cover no-repeat;

  > section {
    box-sizing: border-box;
    width: min(calc(100% - 48px), 1440px);
    height: 92dvh;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(300px, 336px);
    align-items: center;
    gap: 18px;
  }

  @media (max-width: 820px) {
    place-items: start center;

    > section {
      width: 100%;
      height: auto;
      min-height: 100dvh;
      padding: 12px;
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: max(49dvh, 320px) auto;
      align-items: start;
      gap: 12px;
    }
  }
`;

const SpawnPanel = styled.div`
  ${mapPanel}
  display: grid;
  gap: 14px;
  min-width: 0;
  max-height: 100%;
  box-sizing: border-box;
  overflow: auto;
  padding: 18px;
  scrollbar-width: thin;

  h2 {
    margin: 0;
    color: #f0f6ff;
    font-size: 20px;
    line-height: 1.4;
  }

  aside {
    padding: 12px;
    gap: 8px;
  }

  aside label {
    display: flex;
    align-items: center;
    gap: 8px;
    color: #78f8df;
    font:
      13px ui-monospace,
      monospace;
  }

  input,
  select {
    box-sizing: border-box;
    min-height: 36px;
    padding: 6px 9px;
    border: 1px solid #29505d;
    border-radius: 7px;
    background: #102e3b;
    color: #edf6ff;
    font: inherit;
  }

  input {
    width: 100%;
    min-width: 0;
  }

  select {
    justify-self: start;
  }

  input:focus-visible,
  select:focus-visible {
    outline: 2px solid #78f8df;
    outline-offset: 2px;
  }

  small,
  [role="status"] {
    color: #b8c7dd;
    font-size: 13px;
    line-height: 1.55;
  }

  [role="status"]:empty {
    display: none;
  }

  [role="alert"] {
    color: #ffb89d;
  }

  strong {
    color: #82eee3;
    font-size: 14px;
  }

  @media (max-width: 820px) {
    padding: 14px;
  }
`;

const SpawnActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;

  > button {
    flex: 1 1 auto;
  }
`;

const SpawnAction = styled(GameToolbarButton)<{ $primary?: boolean }>`
  min-height: 38px;

  ${({ $primary }) =>
    $primary &&
    css`
      border-color: #8394db;
      background: #302e64;
      color: #f1f4ff;
      font-weight: 650;
    `}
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
  const [spawnError, setSpawnError] = useState("");
  function resetProgress() {
    setAreas([]);
    setScanned(0);
    setPaused(false);
    setMessage("");
    setSpawnError("");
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
  const pending = usePendingOrder();
  const [search, setSearch] = useState(false);
  const [message, setMessage] = useState("");
  const [walletRefresh, setWalletRefresh] = useState<
    "pending" | "ready" | "failed"
  >("pending");
  const walletRefreshStarted = useRef(false);
  const [directoryState, setDirectoryState] = useState<{
    player: string;
    saved: RoundDirectory;
  }>();
  const player = user?.walletType && user.playerName ? user.address : undefined;
  const directory =
    directoryState?.player === player ? directoryState?.saved : undefined;
  const legacyWallet = user && !player ? user.address : undefined;
  useEffect(() => {
    if (!legacyWallet || walletRefreshStarted.current) return;
    walletRefreshStarted.current = true;
    void refreshTagAIProfile(legacyWallet)
      .then(() => setWalletRefresh("ready"))
      .catch((error: unknown) => {
        setMessage(error instanceof Error ? error.message : String(error));
        setWalletRefresh("failed");
      });
  }, [legacyWallet]);
  useEffect(() => {
    if (!player) return;
    let active = true;
    void savedRoundDirectory(player)
      .then((saved) => {
        if (active) setDirectoryState({ player, saved });
      })
      .catch((error: unknown) => {
        if (active)
          setMessage(error instanceof Error ? error.message : String(error));
      });
    return () => {
      active = false;
    };
  }, [player]);
  function failed(e: unknown) {
    setMessage(e instanceof Error ? e.message : String(e));
    setSearch(false);
    setBusy(false);
  }
  async function open() {
    if (!player || !directory || busy) return;
    sessionStorage.removeItem("df.lobby");
    setBusy(true);
    try {
      const data = await folder(player, directory);
      if (!directory.directory) {
        setDirectoryState({ player, saved: await savedRoundDirectory(player) });
      }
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
    if (!player || !user?.playerName || !game || !candidate || busy) return;
    const release = beginAction("spawn-player");
    if (!release) return;
    setSpawnError("");
    setMessage("");
    setBusy(true);
    let signer: Awaited<ReturnType<typeof openSpawnSigner>> | undefined;
    try {
      signer = await openSpawnSigner(user.address);
      await spawnAt(
        player,
        user.playerName,
        game.dir,
        candidate,
        setMessage,
        signer.sign,
      );
      setGame(undefined);
      setMessage("");
      enter({ dir: game.dir, round: game.round, home: candidate });
    } catch (e) {
      setMessage("");
      setSpawnError(e instanceof Error ? e.message : String(e));
    } finally {
      signer?.close();
      release();
      setBusy(false);
    }
  }
  if (legacyWallet && walletRefresh === "pending")
    return (
      <Box>
        <span role="status">正在核对 TagAI 登录信息</span>
      </Box>
    );
  if (!user || !player)
    return (
      <Box>
        <button className="primary" onClick={() => login().catch(failed)}>
          TagAI 登录
        </button>
        <small>本地测试局</small>
        {message}
      </Box>
    );
  return (
    <Box>
      <strong>
        {user.playerName} · {user.address.slice(0, 6)}…{user.address.slice(-4)}
      </strong>
      <button
        className="primary"
        disabled={!ready || busy || !directory}
        onClick={open}
      >
        {directory?.directory ? "开始游戏" : "初次游玩"}
      </button>
      <small>本地测试局 · 注册和出生需要钱包确认</small>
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
              <SpawnPanel>
                <h2>
                  {search
                    ? "正在搜索出生星球"
                    : paused
                      ? "搜索已暂停"
                      : candidate
                        ? "已找到出生星球"
                        : "选择出生区域"}
                </h2>
                <PlanetSection as="aside">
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
                </PlanetSection>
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
                  <strong>
                    {scanned
                      ? "已搜索 " + scanned.toLocaleString() + " 个坐标"
                      : search
                        ? "正在启动探索线程…"
                        : "已暂停"}
                  </strong>
                )}
                <span role="status">{message}</span>
                {spawnError && <small role="alert">{spawnError}</small>}
                <SpawnActions>
                  {candidate && (
                    <SpawnAction
                      $primary
                      disabled={busy || !!pending}
                      aria-busy={pending === "spawn-player"}
                      onClick={confirm}
                    >
                      {pending === "spawn-player" ? (
                        <OrderSpinner />
                      ) : (
                        "确认出生"
                      )}
                    </SpawnAction>
                  )}
                  <SpawnAction
                    $primary={!candidate}
                    disabled={busy || !inRing(point)}
                    onClick={() => {
                      setCandidate(undefined);
                      setMessage("");
                      setSpawnError("");
                      setPaused(search);
                      setSearch(!search);
                    }}
                  >
                    {search
                      ? "暂停搜索"
                      : candidate || paused
                        ? "继续搜索"
                        : "搜索出生星球"}
                  </SpawnAction>
                  <SpawnAction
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
                  </SpawnAction>
                </SpawnActions>
              </SpawnPanel>
            </section>
          </Overlay>,
          document.body,
        )}
    </Box>
  );
}
