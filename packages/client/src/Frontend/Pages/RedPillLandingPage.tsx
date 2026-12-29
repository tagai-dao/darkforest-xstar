import { detachQueuedOrders } from "@backend/BrowserWallet/orderQueue";
import { identity, runLocalGameClock } from "@backend/BrowserWallet/tagai";
import { GameManager } from "@backend/GameLogic/GameManager";
import { GameUIManager } from "@backend/GameLogic/GameUIManager";
import TutorialManager, {
  TutorialState,
} from "@backend/GameLogic/TutorialManager";
import { toExploredChunk } from "@backend/Miner/ChunkUtils";
import { getEthConnection } from "@backend/Network/Blockchain";
import { explore, type GameFolder } from "@backend/Save/BrowserRound";
import {
  areaExploration,
  readExplorationArea,
} from "@backend/Save/ExplorationArea";
import { readExploration } from "@backend/Save/ExplorationSettings";
import {
  type ActionRecord,
  type BoardCursor,
  readWalletActions,
  readWalletTail,
  readWatchedHome,
} from "@backend/Save/FileChunkSource";
import type { GameSaveFiles } from "@backend/Save/GameSave";
import { loadSelectedGame } from "@backend/Save/loadSelectedGame";
import type { EthConnection } from "@df/network";
import { address } from "@df/serde";
import type { EthAddress } from "@df/types";
import { t } from "@frontend/i18n/locale";
import { useComponentValue } from "@latticexyz/react";
import { singletonEntity } from "@latticexyz/store-sync/recs";
import { getNetworkConfig } from "@mud/getNetworkConfig";
import { useMUD } from "@mud/MUDContext";
import { useCallback, useEffect, useRef, useState } from "react";
import styled from "styled-components";

import Viewport from "../Game/Viewport";
import { mapPanel } from "../Styles/mapPanel";
import { TopLevelDivProvider, UIManagerProvider } from "../Utils/AppHooks";
import { unsupportedFeatures } from "../Utils/BrowserChecks";
import UIEmitter, { UIEmitterEvent } from "../Utils/UIEmitter";
import { GameWindowLayout } from "../Views/GameWindowLayout";
import { Terminal, type TerminalHandle } from "../Views/Terminal";
import { HomeLobby } from "./HomeLobby";
import { useHomeAssets } from "./useHomeAssets";

const Wrapper = styled.div`
  width: 100%;
  height: 100vh;
  display: flex;
  justify-content: space-around;
`;

const GameWindow = styled.div`
  position: absolute;
  inset: 0;
`;

const LoadingContent = styled.div`
  position: fixed;
  inset: 0;
  z-index: 20;
  display: grid;
  place-items: center;
  background:
    linear-gradient(#080c24ab, #080921e6),
    var(--cosmos) 70% center / cover;
`;

const LoadingPanel = styled.div`
  ${mapPanel}
  width: min(410px, calc(100% - 36px));
  padding: 32px;
  text-align: center;
  overflow-wrap: anywhere;
  font-size: 14px;
  line-height: 1.8;
  color: #bbc4e7;
  strong {
    display: block;
    color: white;
    font-size: 19px;
  }
  progress {
    display: block;
    width: 100%;
    height: 8px;
    accent-color: #78f8df;
    margin: 18px 0;
  }
  button {
    margin-top: 20px;
    color: white;
    background: #7158ff;
    padding: 8px 24px;
    border-radius: 28px;
    cursor: pointer;
  }
`;

const Spinner = styled.div`
  width: 42px;
  height: 42px;
  border: 3px solid #3e4377;
  border-top-color: #78f8df;
  border-right-color: #966bff;
  border-radius: 50%;
  margin: 0 auto 18px;
  @media (prefers-reduced-motion: no-preference) {
    animation: orbit-spin 1s linear infinite;
  }
  @keyframes orbit-spin {
    to {
      transform: rotate(360deg);
    }
  }
`;

export function RedPillLandingPage() {
  const {
    network: { localVoyages },
    components,
  } = useMUD();
  const ended = useComponentValue(components.GameEnded, singletonEntity)?.ended;
  const paused = useComponentValue(components.Ticker, singletonEntity)?.paused;
  const pausedState = paused ? "paused" : undefined;
  const closed = ended ? "ended" : pausedState;

  const syncProgress = useComponentValue(
    components.SyncProgress,
    singletonEntity,
    {
      message: "Connecting",
      percentage: 0,
      step: "Initialize",
      latestBlockNumber: 0n,
      lastBlockNumberProcessed: 0n,
    },
  );

  // The game loader still writes progress to this handle. There is no interactive console.
  const terminal = useRef<TerminalHandle>();
  const attachTerminal = useCallback((handle: TerminalHandle | null) => {
    terminal.current = handle ?? undefined;
  }, []);
  const gameUIManagerRef = useRef<GameUIManager | null>(null);
  const topLevelContainer = useRef<HTMLDivElement>(null);
  const [gameManager, setGameManager] = useState<GameManager>();
  const [ethConnection, setEthConnection] = useState<EthConnection>();
  const [supported, setSupported] = useState<boolean>();
  const [connectionFailed, setConnectionFailed] = useState(false);
  const [folderSave, setFolderSave] = useState<GameSaveFiles | undefined>();
  const [browserGame, setBrowserGame] = useState<GameFolder>();
  const [watchToken, setWatchToken] = useState(0);
  const [homeReady, setHomeReady] = useState(false);
  const [actionLog, setActionLog] = useState<ActionRecord[]>([]);
  const [folderLoad, setFolderLoad] = useState<
    | { kind: "idle" }
    | { kind: "busy"; done: number; total: number; label: string }
    | { kind: "blocked"; title: string; detail: string }
  >({ kind: "idle" });
  const folderHandleRef = useRef<FileSystemDirectoryHandle | undefined>(
    undefined,
  );
  // 离开时使上一轮的异步载入失效。
  const sessionRef = useRef(0);
  const [importNotice, setImportNotice] = useState<string | undefined>();
  const [importing, setImporting] = useState(false);
  const homeAssets = useHomeAssets(!gameManager);
  const boardCursorRef = useRef<BoardCursor>({
    offset: 0,
    homeModified: 0,
    homeSize: 0,
    actionsOffset: 0,
    priceModified: 0,
    priceSize: 0,
  });
  const importSession = useRef<number>();
  const startupSession = useRef<number>();
  const gameManagerRef = useRef(gameManager);
  gameManagerRef.current = gameManager;

  const contractAddress = address(getNetworkConfig().worldAddress);
  const syncSign =
    syncProgress.step === "live" && syncProgress.percentage === 100;

  useEffect(() => {
    let mounted = true;
    void getEthConnection()
      .then((connection) => {
        if (mounted) setEthConnection(connection);
      })
      .catch(() => {
        if (mounted) setConnectionFailed(true);
      });
    void unsupportedFeatures().then((issues) => {
      if (mounted) setSupported(issues.length === 0);
    });
    return () => {
      mounted = false;
      sessionRef.current++;
      gameUIManagerRef.current?.destroy();
      gameUIManagerRef.current = null;
    };
  }, []);

  const returnToHome = useCallback(() => {
    setImporting(false);
    folderHandleRef.current = undefined;
    boardCursorRef.current = {
      offset: 0,
      homeModified: 0,
      homeSize: 0,
      actionsOffset: 0,
      priceModified: 0,
      priceSize: 0,
    };
    setActionLog([]);
    setWatchToken(0);
    setBrowserGame(undefined);
    setFolderSave(undefined);
    setHomeReady(false);
    setFolderLoad({ kind: "idle" });
  }, []);

  const leaveGame = useCallback(() => {
    sessionStorage.setItem("df.lobby", getNetworkConfig().worldAddress);
    sessionRef.current += 1;
    try {
      gameUIManagerRef.current?.destroy();
    } catch (error) {
      console.error(error);
    }
    gameUIManagerRef.current = null;
    window.df = undefined;
    window.ui = undefined;
    setGameManager(undefined);
    returnToHome();
  }, [returnToHome]);

  useEffect(() => {
    const ui = gameUIManagerRef.current;
    if (!gameManager || !ui) return;
    const detach = () => detachQueuedOrders(ui);
    window.addEventListener("pagehide", detach);
    return () => {
      window.removeEventListener("pagehide", detach);
      detach();
    };
  }, [gameManager]);

  // Ended and paused rounds use the lobby asset view. Drop map input,
  // exploration and queued game actions together when the status changes.
  useEffect(() => {
    if (syncSign && closed && (gameManager || folderSave)) {
      leaveGame();
      setImportNotice(undefined);
    }
  }, [closed, syncSign, gameManager, folderSave, leaveGame]);

  const openWalletFolder = useCallback(
    async (handle: FileSystemDirectoryHandle) => {
      const session = sessionRef.current;
      if (importSession.current === session) return;
      importSession.current = session;
      try {
        setImporting(true);
        setFolderLoad({
          kind: "busy",
          done: 0,
          total: 0,
          label: t("正在读取进度"),
        });
        setImportNotice(undefined);
        const network = getNetworkConfig();
        const result = await loadSelectedGame(handle, network, () => undefined);
        if (session !== sessionRef.current) return;
        if (!result.ok) {
          const sentence =
            result.reason === "ended"
              ? `${result.title}，${result.detail}`
              : `${result.title}。${result.detail}`;
          setFolderLoad({ kind: "idle" });
          setImportNotice(sentence);
          return;
        }
        setImportNotice(undefined);
        if (
          result.save.agent.address.toLowerCase() !==
          identity()?.address.toLowerCase()
        )
          throw Error("账号与存档不匹配");
        folderHandleRef.current = result.directory;
        boardCursorRef.current = {
          ...result.boardPosition,
          homeModified: 0,
          homeSize: 0,
          actionsOffset: 0,
          priceModified: 0,
          priceSize: 0,
        };
        setActionLog([]);
        setHomeReady(result.homeReady);
        setFolderSave(result.save);
        setWatchToken((token) => token + 1);
        setFolderLoad({
          kind: "busy",
          done: 1,
          total: 1,
          label: t("正在进入游戏"),
        });
      } catch (error) {
        if (session !== sessionRef.current) return;
        setFolderLoad({ kind: "idle" });
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        console.error(error);
        setImportNotice(
          error instanceof Error
            ? t("无法打开目录。{0}", error.message)
            : t("无法打开目录。请再选一次钱包目录。"),
        );
      } finally {
        if (importSession.current === session)
          importSession.current = undefined;
        if (session === sessionRef.current) setImporting(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (
      !syncSign ||
      closed ||
      gameManager ||
      !folderSave ||
      !ethConnection ||
      !supported ||
      !terminal.current ||
      !topLevelContainer.current
    )
      return;
    const session = sessionRef.current;
    if (startupSession.current === session) return;
    startupSession.current = session;
    const start = async () => {
      let manager: GameManager | undefined;
      try {
        manager = await GameManager.create({
          mainAccount: folderSave.agent.address as EthAddress,
          connection: ethConnection,
          terminal,
          contractAddress,
          components,
          spectate: true,
          fileSave: folderSave,
        });
        if (session !== sessionRef.current) {
          manager.destroy();
          return;
        }
        const ui = await GameUIManager.create(manager, terminal, localVoyages);
        if (session !== sessionRef.current) {
          ui.destroy();
          return;
        }
        gameUIManagerRef.current = ui;
        window.df = manager;
        window.ui = ui;
        terminal.current?.clear();
        setGameManager(manager);
        setFolderLoad({ kind: "idle" });
      } catch (error) {
        console.error(error);
        manager?.destroy();
        if (session !== sessionRef.current) return;
        leaveGame();
        setImportNotice(t("无法载入游戏进度，请重试。"));
      } finally {
        if (startupSession.current === session)
          startupSession.current = undefined;
      }
    };
    void start();
  }, [
    syncSign,
    closed,
    gameManager,
    folderSave,
    ethConnection,
    supported,
    contractAddress,
    components,
    localVoyages,
    leaveGame,
  ]);

  useEffect(() => {
    UIEmitter.getInstance().emit(UIEmitterEvent.UIChange);
    const ui = gameUIManagerRef.current;
    if (ui) TutorialManager.getInstance(ui).acceptInput(TutorialState.Terminal);
  }, [gameManager]);

  useEffect(() => {
    const handle = folderHandleRef.current;
    if (!handle || watchToken === 0) return;
    const cursor = boardCursorRef.current;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let firstRead = true;
    const pending: ActionRecord[] = [];

    const read = async () => {
      try {
        const actions = await readWalletActions(handle, cursor);
        if (stopped) return;
        if (actions.length > 0)
          setActionLog((current) => [...current, ...actions]);
        if (!firstRead) pending.push(...actions);
        firstRead = false;
        const manager = gameUIManagerRef.current;
        if (manager) {
          for (const action of pending.splice(0)) {
            localVoyages.add(
              action,
              manager,
              components.getChainClockOffsetMs(),
            );
          }
        }
      } catch (error) {
        console.error("Unable to load local actions", error);
      } finally {
        if (!stopped) timer = setTimeout(() => void read(), 1000);
      }
    };
    void read();
    return () => {
      stopped = true;
      clearTimeout(timer);
      localVoyages.clearPreviews();
    };
  }, [watchToken, localVoyages, components]);

  useEffect(() => {
    const handle = folderHandleRef.current;
    if (!handle || watchToken === 0) {
      return;
    }
    let stopped = false;
    let centeredOnHome = false;
    const cursor = boardCursorRef.current;

    const watch = async () => {
      while (!stopped) {
        try {
          const manager = gameManagerRef.current;
          if (manager) {
            const nextCursor = { ...cursor };
            const { chunks, replace, homeText } = await readWalletTail(
              handle,
              nextCursor,
            );
            if (stopped) return;
            if (replace) {
              manager.replaceWatchedChunks(chunks.map(toExploredChunk));
            } else {
              for (const chunk of chunks) {
                manager.ingestWatchedChunk(toExploredChunk(chunk));
              }
            }
            const home = readWatchedHome(homeText);
            if (home && !manager.getHomeCoords()) {
              manager.adoptWatchedHome(home);
            }
            if (home) {
              setHomeReady(true);
            }
            // 家的文件可能比画面晚到。没有上次镜头时，下一轮再移到家。
            if (home && !centeredOnHome) {
              try {
                const viewport = Viewport.getInstance();
                if (!viewport.getStorage()) {
                  viewport.focus(home.coords, 96);
                }
                centeredOnHome = true;
              } catch {
                // Viewport 尚未初始化。
              }
            }
            // Advance only after applying the batch. A cancelled effect or a
            // failed ingest must leave these rows available to the next poll.
            cursor.offset = nextCursor.offset;
            cursor.boardPrefix = nextCursor.boardPrefix;
            cursor.boardModified = nextCursor.boardModified;
            cursor.boardSize = nextCursor.boardSize;
            cursor.homeModified = nextCursor.homeModified;
            cursor.homeSize = nextCursor.homeSize;
            cursor.priceModified = nextCursor.priceModified;
            cursor.priceSize = nextCursor.priceSize;
          }
        } catch (error) {
          console.error(error);
        }
        // Match the explorer's append interval instead of probing files every frame.
        await new Promise<void>((resolve) => setTimeout(resolve, 500));
      }
    };
    void watch();
    return () => {
      stopped = true;
    };
  }, [watchToken]);

  useEffect(() => {
    if (!closed && gameManager && browserGame?.home) return runLocalGameClock();
  }, [gameManager, browserGame, closed]);

  useEffect(() => {
    if (closed || !gameManager || !browserGame?.home) return;
    const home = browserGame.home.coords;
    let stop: (() => void) | undefined;
    const start = () => {
      stop?.();
      const player = gameManager.getAccount();
      if (!player) return;
      const game = {
        chainId: getNetworkConfig().chainId,
        world: gameManager.getContractAddress(),
      };
      const settings = readExploration(game, player);
      if (settings.paused) return;
      const area =
        settings.pattern === areaExploration
          ? readExplorationArea(game, player)
          : undefined;
      stop = explore(
        browserGame!,
        settings.pattern === "宇宙中心" ? { x: 0, y: 0 } : home,
        settings.cores,
        settings.pattern,
        () => {},
        (e) => {
          console.error(e);
          alert("地图写入失败，探索已暂停");
        },
        {
          innerRadius: () => gameManager.getInnerRadius(),
          outerRadius: gameManager.getWorldRadius(),
          area,
          onAreaComplete: () =>
            UIEmitter.getInstance().emit(
              UIEmitterEvent.ExplorationAreaComplete,
            ),
          hasChunk: (chunk) =>
            gameManager.persistentChunkStore.hasMinedChunk(chunk),
        },
      );
    };
    start();
    window.addEventListener("df-explore", start);
    return () => {
      stop?.();
      window.removeEventListener("df-explore", start);
    };
  }, [gameManager, browserGame, closed]);
  let notice = importNotice;
  if (!closed && connectionFailed)
    notice = t("游戏网络暂时不可用，请刷新重试。");
  if (!closed && supported === false)
    notice = t("请使用支持本地存档的桌面浏览器进入游戏。");

  if (!syncSign && gameManager) {
    return (
      <LoadingContent>
        <LoadingPanel role="status">
          <Spinner />
          <strong>{t("正在同步星图")}</strong>
          <progress
            aria-label={t("星图同步进度")}
            value={syncProgress.percentage}
            max={100}
          />
          {syncProgress.step} · {syncProgress.percentage.toFixed()}%
          <div>
            <button type="button" onClick={leaveGame}>
              {t("回到首页")}
            </button>
          </div>
        </LoadingPanel>
      </LoadingContent>
    );
  }

  return (
    <>
      <Wrapper>
        {folderLoad.kind !== "idle" && (
          <LoadingContent>
            <LoadingPanel role="status">
              {folderLoad.kind === "busy" ? (
                <>
                  <Spinner />
                  <strong>{folderLoad.label}</strong>
                  {folderLoad.total > 0 && (
                    <>
                      <progress
                        aria-label={folderLoad.label}
                        value={folderLoad.done}
                        max={folderLoad.total}
                      />
                      {folderLoad.done} / {folderLoad.total}
                    </>
                  )}
                  <div>
                    <button type="button" onClick={leaveGame}>
                      {t("回到首页")}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <strong>{folderLoad.title}</strong>
                  <p>{folderLoad.detail}</p>
                  <button type="button" onClick={returnToHome}>
                    {t("回到首页")}
                  </button>
                </>
              )}
            </LoadingPanel>
          </LoadingContent>
        )}
        {!gameManager && (
          <HomeLobby
            enter={(game) => {
              setBrowserGame(game);
              void openWalletFolder(game.dir);
            }}
            assets={homeAssets}
            notice={notice}
            importing={importing}
            closed={syncSign ? closed : undefined}
            syncing={!syncSign || (!closed && (!supported || !ethConnection))}
          />
        )}
        {gameUIManagerRef.current &&
          topLevelContainer.current &&
          gameManager && (
            <GameWindow>
              <TopLevelDivProvider value={topLevelContainer.current}>
                <UIManagerProvider value={gameUIManagerRef.current}>
                  <GameWindowLayout
                    showPublicStatus
                    homeReady={homeReady}
                    guideWallet={
                      folderLoad.kind === "idle"
                        ? folderSave?.agent.address
                        : undefined
                    }
                    actions={actionLog}
                    onReturnHome={leaveGame}
                  />
                </UIManagerProvider>
              </TopLevelDivProvider>
            </GameWindow>
          )}
        <div hidden>
          <Terminal ref={attachTerminal} promptCharacter=">" visible={false} />
        </div>
        <div ref={topLevelContainer} />
      </Wrapper>
    </>
  );
}
