import { beginAction } from "@backend/BrowserWallet/pending";
import { OrderButton } from "./OrderSpinner";
import {
  openGameSigner,
  type GameSigner,
} from "@backend/BrowserWallet/spawnSigner";
import { readSeasonNftAvailability } from "@backend/BrowserWallet/assetWalletActions";
import { LocalStake } from "./LocalStake";
import { localGame } from "@backend/BrowserWallet/tagai";
import { encodeFunctionData as encodeClaim, parseAbi as claimAbi } from "viem";
import { confirmedExchange } from "@backend/BrowserWallet/exchange";
import { CONTRACT_PRECISION, EMPTY_ADDRESS } from "@df/constants";
import { formatWholeToken, getMaterialScoreMultiplier } from "@df/gamelogic";
import { locationIdFromHexStr } from "@df/serde";
import type { MaterialType, Planet } from "@df/types";
import { t } from "@frontend/i18n/locale";
import { useComponentValue, useEntityQuery } from "@latticexyz/react";
import { Has } from "@latticexyz/recs";
import { singletonEntity } from "@latticexyz/store-sync/recs";
import { useMUD } from "@mud/MUDContext";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styled from "styled-components";
import { type Address, formatUnits, isAddress, zeroAddress } from "viem";

import {
  copyText,
  formatClaimCommunityOrder,
  formatClaimRewardsOrder,
} from "../../Backend/GameLogic/moveOrder";
import { engineConsts } from "../../Shared/renderer/EngineConsts";
import Viewport from "../Game/Viewport";
import { HelpPane } from "../Panes/HelpPane";
import { mapPanel, PanelBody } from "../Styles/mapPanel";
import { useUIManager } from "../Utils/AppHooks";
import { useGameShortcut } from "../Utils/useGameShortcut";
import { usePanelSeen } from "../Utils/usePanelSeen";
import type { PlanetShortcutControls } from "../Utils/usePlanetShortcuts";
import { getMaterialColor } from "../Utils/materialColor";
import UIEmitter, {
  type GuidedOrderKind,
  UIEmitterEvent,
} from "../Utils/UIEmitter";
import { StatusBar, StatusStack, WalletStatus } from "./BrowserWallet";
import { NotificationsPane } from "../Views/Notifications";
import { BuyJunkOrderPanel } from "./BuyJunkOrderPanel";
import {
  readRewardClaimQuote,
  type RewardClaimKind,
  RewardClaimQuoteError,
} from "./claimRewardOrder";
import {
  formatNativeBalance,
  type GameAccountSnapshot,
  readGameAccountSnapshot,
} from "./gameAccountSnapshot";
import { GuildOrderPanel, useCurrentGuild } from "./GuildOrderPanel";
import { RippleText } from "./Labels/SpacetimeRipLabel";
import {
  collectOwnedArtifacts,
  type OwnedArtifactLine,
} from "./ownedArtifacts";
import {
  heldByAccount,
  MATERIAL_NAME,
  OwnedArtifactsPanel,
  OwnedPlanetsPanel,
  RevealedPlanetsPanel,
} from "./OwnedPlanetsPanel";
import { StakedNftPreview } from "./StakedNftPreview";
import { TokenPurchase } from "./TokenPurchase";
import { useLiveKills } from "./useLiveKills";
import { useFinalArtifacts } from "./useFinalArtifacts";
import { hasUnseenRevealedPlanet } from "./revealedPlanetAlerts";
import { useGuildInviteAlerts } from "./useGuildInviteAlerts";

const InfoPanel = styled.div`
  box-sizing: border-box;
  min-height: 0;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  ${mapPanel}
  font-size: 12px;
  line-height: 1.7;
`;

function Panel({
  children,
  scope,
}: {
  children: React.ReactNode;
  scope: string;
}) {
  return (
    <>
      <StatusBar>
        <WalletStatus />
        <NotificationsPane key={scope} />
      </StatusBar>
      <StatusStack data-status-stack>
        <InfoPanel data-public-status>{children}</InfoPanel>
      </StatusStack>
    </>
  );
}

const HomeNotice = styled.div`
  position: fixed;
  top: 72px;
  left: 50%;
  z-index: 6;
  transform: translateX(-50%);
  max-width: 520px;
  padding: 14px 16px;
  background: rgba(40, 16, 16, 0.92);
  color: #ffd0d0;
  font-family: "Start Press 2P", sans-serif;
  font-size: 11px;
  line-height: 1.8;
  text-align: center;
`;

const TitleRow = styled.div`
  flex: none;
  display: flex;
  align-items: baseline;
  gap: 10px;

  &[data-expanded="true"] {
    margin-bottom: 8px;
    padding-bottom: 7px;
    border-bottom: 1px solid #26374c;
  }
`;

const Title = styled.div`
  color: #f0f6ff;
  font-size: 14px;
  font-weight: 700;
`;

const InfoGroup = styled.div`
  display: grid;
  gap: 2px;
  margin: 6px 0;
  padding: 6px 8px;
  border: 1px solid #404977;
  border-radius: 8px;
  background: #0c122b;
`;

const RewardLine = styled.div`
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr) max-content;
  align-items: baseline;
  column-gap: 8px;

  > span:nth-child(2) {
    text-align: right;
    overflow-wrap: anywhere;
  }
`;

const RefreshButton = styled.button`
  background: none;
  border: none;
  padding: 0;
  color: #78f8df;
  font: inherit;
  cursor: pointer;
  &:hover {
    text-decoration: underline;
  }

  &:disabled {
    color: #6d7b8c;
    cursor: default;
    text-decoration: none;
  }
`;

// 标题行最右边的收起/展开开关，用 margin-left:auto 推到右端
const CollapseButton = styled.button`
  margin-left: auto;
  background: none;
  border: none;
  padding: 0;
  color: #78f8df;
  font: inherit;
  cursor: pointer;
  &:hover {
    text-decoration: underline;
  }
`;

const ClaimButton = styled.button`
  background: none;
  border: none;
  padding: 0;
  color: #78f8df;
  font: inherit;
  cursor: pointer;
  &:hover {
    text-decoration: underline;
  }

  &:disabled {
    color: #6d7b8c;
    cursor: default;
    text-decoration: none;
  }
`;

const WalletAction = styled(ClaimButton)`
  display: inline-flex;
  align-items: baseline;
  gap: 4px;

  &:hover {
    color: #d5f9ff;
  }

  &:focus-visible {
    outline: 1px solid #78f8df;
    outline-offset: 3px;
  }
`;

const CombatStats = styled.dl`
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  align-items: baseline;
  column-gap: 12px;
  margin: 6px 0;
  padding: 4px 8px 5px;
  border: 1px solid #484882;
  border-radius: 8px;
  background: linear-gradient(120deg, #30285f, #1a2444);
  color: #bfd6ed;

  dd {
    margin: 0;
    text-align: right;
  }
`;

const ScoreValue = styled.dd`
  color: #ffbbd8;
  font-size: 20px;
  font-weight: 800;
  line-height: 1.4;
`;

const ResourceLine = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;

  > :last-child {
    text-align: right;
    overflow-wrap: anywhere;
  }
`;

const SilverLine = styled(ResourceLine)`
  color: rgb(${engineConsts.colors.gold.join(" ")});
`;

const MaterialMultiplier = styled.span`
  margin-left: 0.4em;
  font-weight: 650;
`;

const OpenButton = styled.button`
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 6px;
  grid-template-rows: auto auto;
  align-content: center;
  align-items: center;
  gap: 2px 8px;
  width: 100%;
  min-height: 54px;
  padding: 6px 9px;
  background: #242b54;
  border: 1px solid #404977;
  border-radius: 8px;
  color: #d8eafb;
  font: inherit;
  cursor: pointer;
  text-align: left;

  &::after {
    content: "";
    grid-column: 2;
    grid-row: 1 / span 2;
    width: 5px;
    height: 5px;
    border-right: 1px solid #8fb9d3;
    border-top: 1px solid #8fb9d3;
    transform: rotate(45deg);
  }

  &:hover,
  &[aria-expanded="true"] {
    background: #343d78;
    border-color: #8d8fff;
  }

  &:focus-visible {
    outline: 2px solid #8bdfff;
    outline-offset: 1px;
  }
`;

const AssetValue = styled.span`
  grid-column: 1;
  grid-row: 1;
  overflow: hidden;
  color: #e6f4ff;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.15;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const AssetLabel = styled.span`
  grid-column: 1;
  grid-row: 2;
  color: #a6bfd8;
  line-height: 1.25;
`;

const UnreadDot = styled.span`
  position: absolute;
  top: 6px;
  right: 7px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #ff595e;
`;

const AssetButtons = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  margin-block: 6px;
`;

const WalletDetails = styled.dl`
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 2px 12px;
  margin: 6px 0;
  padding: 6px 8px;
  background: #0c122b;
  border: 1px solid #32365c;
  border-radius: 8px;

  dt {
    color: #a9bdd4;
  }

  dd {
    margin: 0;
    color: #e6f4ff;
    font-weight: 600;
    text-align: right;
    overflow-wrap: anywhere;
  }
`;

const WalletNftDetails = styled.dd`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: flex-end;
  gap: 2px 8px;
`;

const StakedScoreValue = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
`;

const StakeHint = styled.span`
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  border: 1px solid #8edff3;
  border-radius: 50%;
  color: #8edff3;
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
  cursor: help;

  &:focus-visible {
    outline: 2px solid #8bdfff;
    outline-offset: 1px;
  }
`;

const StakeHintBubble = styled.span`
  display: none;
  position: absolute;
  right: 0;
  top: calc(100% + 6px);
  z-index: 3;
  width: max-content;
  max-width: 196px;
  padding: 6px 8px;
  border: 1px solid #47827f;
  border-radius: 6px;
  background: #143745;
  color: #e6f4ff;
  font-size: 12px;
  font-weight: 400;
  line-height: 1.45;
  text-align: left;
  white-space: normal;

  ${StakeHint}:hover &,
  ${StakeHint}:focus &,
  ${StakeHint}:focus-visible & {
    display: block;
  }
`;

const WalletReadError = styled.div`
  color: #ffbe9f;
`;

type MaterialLine = {
  id: MaterialType;
  name: string;
  amount: number;
};

type WalletFacts = {
  planetCount: number;
  artifacts: OwnedArtifactLine[];
  silver?: number;
  // 链上 junk 就是额度。0 级星球占 50，出生上限是 1000。这里不要再除以 1000。
  junkUsed?: number;
  junkLimit?: number;
  // PlayerScore 与提取量同一单位。这里除以 1000，和银的显示一致。
  score?: number;
  materials: MaterialLine[];
};

const EMPTY_FACTS: WalletFacts = {
  planetCount: 0,
  artifacts: [],
  materials: [],
};

type AccountRead = {
  key: string;
  snapshot?: GameAccountSnapshot;
  nftAvailability?: Awaited<ReturnType<typeof readSeasonNftAvailability>>;
  failed?: boolean;
};

// 待领是 18 位的 wei；页面只显示整枚 AIPRO。
function wholeAipro(wei: bigint): string {
  return formatWholeToken(wei);
}

function whole(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) {
    return "...";
  }
  return Math.round(value).toLocaleString("zh-CN");
}

function sumMaterials(planets: Planet[]): MaterialLine[] {
  const totals = new Map<number, number>();
  for (const planet of planets) {
    for (const material of planet.materials ?? []) {
      if (material.materialAmount <= 0) {
        continue;
      }
      totals.set(
        material.materialId,
        (totals.get(material.materialId) ?? 0) + material.materialAmount,
      );
    }
  }
  return [...totals.entries()].map(([id, amount]) => ({
    id: id as MaterialType,
    name: MATERIAL_NAME[id] ?? t("材料{0}", id),
    amount,
  }));
}

const COLLAPSED_KEY = "df.publicStatus.collapsed";

/** 读上次是否收起；隐私模式等读不到本地存储时当作展开。 */
function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

function saveCollapsed(collapsed: boolean): void {
  try {
    window.localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0");
  } catch {
    // 存不了就只在本次页面里生效
  }
}

export function PublicGameStatus({
  homeReady,
  planetShortcuts,
  planetsOpen,
  setPlanetsOpen,
  onOpenGuide,
}: {
  homeReady: boolean;
  planetShortcuts: PlanetShortcutControls;
  planetsOpen: boolean;
  setPlanetsOpen: (open: boolean) => void;
  onOpenGuide: () => void;
}) {
  const uiManager = useUIManager();
  const [tick, setTick] = useState<number | undefined>();
  const [facts, setFacts] = useState<WalletFacts>(EMPTY_FACTS);
  // 右上角面板是否收起。记在本地，刷新页面后保持上次的选择。
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const toggleCollapsed = () => {
    setCollapsed((current) => {
      saveCollapsed(!current);
      return !current;
    });
  };
  const [revealedOpen, setRevealedOpen] = useState(false);
  const [artifactsOpen, setArtifactsOpen] = useState(false);
  const [guildOpen, setGuildOpen] = useState(false);
  const [junkBuyOpen, setJunkBuyOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  // 这些面板共用屏幕左上角的位置，打开一个之前先收起其他的。
  const closePanels = () => {
    setPlanetsOpen(false);
    setRevealedOpen(false);
    setArtifactsOpen(false);
    setGuildOpen(false);
    setJunkBuyOpen(false);
    setHelpOpen(false);
  };
  const openGuild = () => {
    closePanels();
    setGuildOpen(true);
  };
  useGameShortcut("gameInfo", toggleCollapsed);
  useGameShortcut("help", () => {
    closePanels();
    setHelpOpen(!helpOpen);
  });
  useGameShortcut("planets", () => {
    closePanels();
    setPlanetsOpen(!planetsOpen);
  });
  useGameShortcut("artifacts", () => {
    closePanels();
    setArtifactsOpen(!artifactsOpen);
  });
  // 公会是模态弹窗，它自己打开时也要能用同一个键关掉。
  useGameShortcut(
    "guild",
    () => {
      if (guildOpen) setGuildOpen(false);
      else openGuild();
    },
    guildOpen,
  );
  const [accountRead, setAccountRead] = useState<AccountRead>();
  const [refreshing, setRefreshing] = useState(false);
  const [claimCopy, setClaimCopy] = useState<{
    key: string;
    kind?: RewardClaimKind;
    error?: string;
  }>();
  const claimRequest = useRef<symbol | undefined>(undefined);
  const seenFacts = useRef("");
  const refreshAccount = useRef<(() => Promise<void>) | undefined>(undefined);
  const {
    network: { publicClient, worldAddress },
    components: { DFXStarConfig, GamePassNFT, GameEnded, RevealedPlanet },
  } = useMUD();
  const revealedEntities = useEntityQuery([Has(RevealedPlanet)]);
  const revealedPlanets = useMemo(() => {
    const contracts = uiManager.getGameManager().getContractAPI();
    return revealedEntities.flatMap((entity) => {
      const coords = contracts.getRevealedCoordsByIdIfExists(
        locationIdFromHexStr(entity),
      );
      return coords ? [coords] : [];
    });
  }, [revealedEntities, uiManager]);
  const revealedIds = useMemo(
    () => revealedPlanets.map(({ hash }) => hash),
    [revealedPlanets],
  );
  const closeRevealed = useCallback(() => setRevealedOpen(false), []);
  const manual = localGame;
  const star = useComponentValue(DFXStarConfig, singletonEntity);
  const ended = useComponentValue(GameEnded, singletonEntity)?.ended;
  const pass = useComponentValue(GamePassNFT, singletonEntity);
  const account = uiManager.getAccount()?.toLowerCase() as Address | undefined;
  const playerScope = `${publicClient.chain.id}:${worldAddress.toLowerCase()}:${account}`;
  const kills = useLiveKills(account);
  const guild = useCurrentGuild(account);
  const unreadGuildInvites = useGuildInviteAlerts(
    playerScope,
    account,
    guild.ready,
    guildOpen,
    openGuild,
  );
  const seenRevealed = usePanelSeen(
    `df.revealedPlanets.seen:${playerScope}`,
    revealedIds,
    revealedOpen,
    guild.ready,
  );
  const chunkStore = uiManager.getGameManager().getChunkStore();
  const unreadRevealed = useMemo(
    () =>
      guild.ready &&
      !revealedOpen &&
      hasUnseenRevealedPlanet(revealedPlanets, seenRevealed, (footprint) =>
        chunkStore.getChunkByFootprint(footprint),
      ),
    [
      guild.ready,
      revealedOpen,
      revealedPlanets,
      seenRevealed,
      chunkStore,
      chunkStore.chunkRevision,
    ],
  );
  const finalArtifacts = useFinalArtifacts(!!ended, facts.artifacts, account);
  const noGuildLabel = guild.ready ? t("未加入") : t("同步中…");
  const claimKey = [publicClient.uid, worldAddress, account].join(":");
  const currentClaim = claimCopy?.key === claimKey ? claimCopy : undefined;
  const canCheckClaim = Boolean(
    account && account !== EMPTY_ADDRESS && worldAddress,
  );
  useEffect(
    () => () => {
      claimRequest.current = undefined;
    },
    [claimKey],
  );
  const aipro = star?.paymentToken;
  const locker = pass?.addr;
  const pool = star?.scoreStakingPool;
  const community = star?.community;
  const readKey = [
    publicClient.uid,
    worldAddress,
    account,
    aipro,
    locker,
    pool,
    community,
  ].join(":");
  const currentRead = accountRead?.key === readKey ? accountRead : undefined;
  const wallet = currentRead?.snapshot;
  const reward = wallet?.reward;
  const nativeSymbol =
    wallet?.native.symbol ??
    publicClient.chain?.nativeCurrency?.symbol ??
    "BNB";
  const tokenSymbol = wallet?.aipro?.symbol ?? t("游戏代币");
  const tokenBalance = wallet?.aipro
    ? formatWholeToken(wallet.aipro.amount, wallet.aipro.decimals)
    : "—";
  const stakedNftId = wallet?.stakedNftId;
  const nftAvailability = currentRead?.nftAvailability;
  const showNftGuide =
    !ended && stakedNftId === null && nftAvailability === "unavailable";
  // 待入池积分 = 游戏分数减去已入池积分。两边都读到后，才能判断是否提示质押。
  const pendingScore =
    reward && facts.score !== undefined
      ? Math.max(0, facts.score - Number(reward.stakedScore) / 1000)
      : undefined;
  const showStakeHint = reward?.stakedScore === 0n && !!pendingScore;
  const stakeHint = t("需要质押 NFT，才能进行 AIPRO 矿池挖矿。");
  let stakedNftLabel = "—";
  if (stakedNftId === null) stakedNftLabel = t("未质押");
  else if (stakedNftId !== undefined) stakedNftLabel = `#${stakedNftId}`;

  // 余额、质押和待领奖励共享同一个链上快照。
  useEffect(() => {
    if (!account || account === EMPTY_ADDRESS) return;
    let stopped = false;
    let latestRequest = 0;
    const read = async () => {
      const request = ++latestRequest;
      try {
        const snapshot = await readGameAccountSnapshot(publicClient, account, {
          aipro,
          locker,
          pool,
          community,
        });
        const nftAvailability =
          !ended && snapshot.stakedNftId === null && locker && isAddress(locker)
            ? await readSeasonNftAvailability(
                publicClient,
                snapshot.blockNumber,
                account,
                locker,
              ).catch((error) => {
                console.error("NFT availability Multicall3 failed", error);
                return undefined;
              })
            : undefined;
        if (!stopped && request === latestRequest) {
          setAccountRead({ key: readKey, snapshot, nftAvailability });
        }
      } catch {
        if (!stopped && request === latestRequest) {
          setAccountRead({ key: readKey, failed: true });
        }
      }
    };
    const exchange = confirmedExchange.subscribe((event) => {
      if (
        event.player.toLowerCase() === account.toLowerCase() &&
        event.world.toLowerCase() === worldAddress.toLowerCase()
      )
        void read();
    });
    refreshAccount.current = read;
    void read();
    const timer = window.setInterval(() => void read(), 30_000);
    return () => {
      stopped = true;
      exchange.unsubscribe();
      refreshAccount.current = undefined;
      window.clearInterval(timer);
    };
  }, [
    account,
    aipro,
    community,
    ended,
    locker,
    pool,
    publicClient,
    readKey,
    worldAddress,
  ]);

  const refresh = () => {
    if (refreshing) {
      return;
    }
    setRefreshing(true);
    // 清掉签名，下一帧会刷新本地游戏数据。
    seenFacts.current = "";
    void Promise.resolve(refreshAccount.current?.()).finally(() => {
      setRefreshing(false);
    });
  };

  const copyOrder = (text: string, label: string, kind?: GuidedOrderKind) => {
    void copyText(text).then((copied) => {
      UIEmitter.getInstance().emit(UIEmitterEvent.MoveOrderCopied, {
        text,
        copied,
        label,
        kind,
      });
    });
  };

  const copyClaimOrder = async (kind: RewardClaimKind) => {
    if (!account || !canCheckClaim || claimRequest.current) return;

    const release = manual ? beginAction(`claim-reward:${kind}`) : undefined;
    if (manual && !release) return;
    const request = Symbol();
    claimRequest.current = request;
    setClaimCopy({ key: claimKey, kind });
    const isActiveGame = () =>
      uiManager.getGameManager().getContractAddress().toLowerCase() ===
        worldAddress.toLowerCase() &&
      uiManager.getAccount()?.toLowerCase() === account;

    let signer: GameSigner | undefined;
    try {
      if (!isActiveGame())
        throw new RewardClaimQuoteError(t("当前钱包或 World 已变化，请重试"));
      if (manual) signer = openGameSigner();
      const quote = await readRewardClaimQuote(publicClient, {
        kind,
        worldAddress: worldAddress as Address,
        account,
      });
      if (claimRequest.current !== request) return;
      if (!isActiveGame())
        throw new RewardClaimQuoteError(t("当前钱包或 World 已变化，请重试"));

      if (signer) {
        if (kind === "game")
          await signer.send(
            quote.pool,
            encodeClaim({
              abi: claimAbi(["function claimExternalRewards() payable"]),
              functionName: "claimExternalRewards",
            }),
            quote.valueWei,
          );
        else
          await signer.send(
            quote.community,
            encodeClaim({
              abi: claimAbi([
                "function withdrawPoolsRewards(address[]) payable",
              ]),
              functionName: "withdrawPoolsRewards",
              args: [[quote.pool]],
            }),
            quote.valueWei,
          );
        refresh();
      } else if (kind === "game") {
        copyOrder(
          formatClaimRewardsOrder(quote),
          t("已复制游戏奖励领取单，直接粘贴给 agent"),
          "claim-rewards",
        );
      } else {
        copyOrder(
          formatClaimCommunityOrder(quote),
          t("已复制社区奖励领取单，直接粘贴给 agent"),
        );
      }
      setClaimCopy(undefined);
    } catch (error) {
      if (claimRequest.current === request) {
        setClaimCopy({
          key: claimKey,
          error:
            error instanceof RewardClaimQuoteError
              ? error.message
              : t("无法核对链上领奖信息，请重试"),
        });
      }
    } finally {
      signer?.close();
      release?.();
      if (claimRequest.current === request) claimRequest.current = undefined;
    }
  };

  useEffect(() => {
    let framed = false;
    let stopped = false;
    let keptTick: number | undefined;
    const read = () => {
      if (stopped) {
        return;
      }
      let nextTick = keptTick;
      try {
        nextTick = uiManager.getCurrentTick();
        keptTick = nextTick;
        if (!homeReady && !framed) {
          const framingRadius = Math.round(uiManager.getInnerRadius());
          if (framingRadius > 0) {
            Viewport.getInstance().focus({ x: 0, y: 0 }, framingRadius * 2.4);
            framed = true;
          }
        }
      } catch {
        // 画面或内圈表还没准备好。
      }

      const next: WalletFacts = {
        planetCount: 0,
        artifacts: [],
        materials: [],
      };
      try {
        const playerAccount = uiManager.getAccount();
        if (playerAccount) {
          const owner = playerAccount.toLowerCase();
          const held = heldByAccount(uiManager.getAllOwnedPlanets(), owner);
          next.planetCount = held.length;
          const game = uiManager.getGameManager();
          next.artifacts = collectOwnedArtifacts(
            held,
            (id) => game.getArtifactWithId(id),
            game.getMyArtifacts(),
            (id) => game.getPlanetWithId(id),
            owner,
          );
          next.silver = held.reduce((sum, planet) => sum + planet.silver, 0);
          next.materials = sumMaterials(held);
          const player = game.getPlayer(playerAccount);
          if (player) {
            next.junkUsed = player.junk;
            next.junkLimit = player.junkLimit;
            if (player.score !== undefined) {
              next.score = player.score / CONTRACT_PRECISION;
            }
          }
        }
      } catch {
        // 钱包或星球列表还没建好。
      }
      const signature = [
        nextTick,
        next.planetCount,
        next.artifacts
          .map(
            (artifact) =>
              `${artifact.id}:${artifact.name}:${artifact.rarity}:${artifact.place}:${artifact.planetId ?? ""}`,
          )
          .join(","),
        next.junkUsed,
        next.junkLimit,
        next.score,
        next.silver,
        next.materials
          .map((material) => `${material.id}:${material.amount}`)
          .join(","),
      ].join("|");
      if (signature !== seenFacts.current) {
        seenFacts.current = signature;
        setTick(nextTick);
        setFacts(next);
      }
      requestAnimationFrame(read);
    };
    read();
    return () => {
      stopped = true;
    };
  }, [homeReady, uiManager]);

  return (
    <>
      <Panel scope={playerScope}>
        <TitleRow data-expanded={!collapsed}>
          <Title>{t("游戏信息")}</Title>
          <RefreshButton type="button" disabled={refreshing} onClick={refresh}>
            {refreshing ? t("刷新中") : t("刷新")}
          </RefreshButton>
          <RefreshButton type="button" onClick={onOpenGuide}>
            {t("新手指引")}
          </RefreshButton>
          <CollapseButton
            type="button"
            data-guide-target={collapsed ? "expand-status" : undefined}
            aria-expanded={!collapsed}
            onClick={toggleCollapsed}
          >
            {collapsed ? t("展开") : t("收起")}
          </CollapseButton>
        </TitleRow>
        {!collapsed && (
          <PanelBody>
            <InfoGroup role="group" aria-label={t("垃圾额度和奖励")}>
              <RewardLine>
                <span>{t("垃圾额度")}</span>
                <span>
                  {whole(facts.junkUsed)} / {whole(facts.junkLimit)}
                </span>
                <ClaimButton
                  type="button"
                  data-guide-target="buy-junk"
                  disabled={facts.junkLimit === undefined}
                  onClick={() => {
                    closePanels();
                    setJunkBuyOpen(true);
                  }}
                >
                  {t("购买")}
                </ClaimButton>
              </RewardLine>
              <RewardLine data-guide-target="game-rewards">
                <span>{t("游戏奖励")}</span>
                <span>
                  {reward ? wholeAipro(reward.game) : "..."} {tokenSymbol}
                </span>
                <OrderButton
                  button={ClaimButton}
                  action={manual ? "claim-reward:game" : undefined}
                  type="button"
                  data-guide-target="claim-game-rewards"
                  disabled={!canCheckClaim || currentClaim?.kind !== undefined}
                  onClick={() => void copyClaimOrder("game")}
                >
                  {currentClaim?.kind === "game" ? t("核对中…") : t("领取")}
                </OrderButton>
              </RewardLine>
              <RewardLine>
                <span>{t("社区奖励")}</span>
                <span>
                  {reward?.communityPending === undefined
                    ? "..."
                    : wholeAipro(reward.communityPending)}{" "}
                  {tokenSymbol}
                </span>
                <OrderButton
                  button={ClaimButton}
                  action={manual ? "claim-reward:community" : undefined}
                  type="button"
                  disabled={!canCheckClaim || currentClaim?.kind !== undefined}
                  onClick={() => void copyClaimOrder("community")}
                >
                  {currentClaim?.kind === "community"
                    ? t("核对中…")
                    : t("领取")}
                </OrderButton>
              </RewardLine>
              {currentClaim?.error && (
                <div role="alert">{currentClaim.error}</div>
              )}
            </InfoGroup>
            <WalletDetails aria-label={t("钱包资产")}>
              <dt>
                {tokenSymbol} {t("余额")}
              </dt>
              <dd
                title={
                  wallet?.aipro
                    ? formatUnits(wallet.aipro.amount, wallet.aipro.decimals)
                    : undefined
                }
              >
                {wallet?.aipro &&
                publicClient.chain?.id === 56 &&
                aipro &&
                isAddress(aipro) &&
                aipro.toLowerCase() !== zeroAddress ? (
                  <TokenPurchase
                    key={`${claimKey}:${aipro}`}
                    token={aipro}
                    symbol={tokenSymbol}
                    publicClient={publicClient}
                    copyLabel={t("复制交易指令")}
                    renderTrigger={(open) => (
                      <WalletAction
                        type="button"
                        aria-haspopup="dialog"
                        aria-label={t(
                          "{0} 余额 {1}，点击购买",
                          tokenSymbol,
                          tokenBalance,
                        )}
                        onClick={open}
                      >
                        {tokenBalance} <span aria-hidden="true">↗</span>
                      </WalletAction>
                    )}
                  />
                ) : (
                  tokenBalance
                )}
              </dd>
              <dt>
                {nativeSymbol} {t("余额")}
              </dt>
              <dd
                title={
                  wallet
                    ? formatUnits(wallet.native.amount, wallet.native.decimals)
                    : undefined
                }
              >
                {wallet ? formatNativeBalance(wallet.native) : "—"}
              </dd>
              <dt>{t("已入池积分")}</dt>
              <dd>
                {reward ? (
                  <StakedScoreValue>
                    {formatUnits(reward.stakedScore, 3)}
                    {showStakeHint ? (
                      <StakeHint tabIndex={0} aria-label={stakeHint}>
                        ?
                        <StakeHintBubble role="tooltip">
                          {stakeHint}
                        </StakeHintBubble>
                      </StakeHint>
                    ) : null}
                  </StakedScoreValue>
                ) : (
                  "—"
                )}
              </dd>
              <dt>{t("待入池积分")}</dt>
              <dd>
                {pendingScore === undefined
                  ? "—"
                  : pendingScore.toLocaleString()}
              </dd>
              <dt>{t("质押 NFT ID")}</dt>
              <WalletNftDetails>
                {showNftGuide ? (
                  <a
                    href="/docs/pool#nft"
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      color: "#8edff3",
                      textDecoration: "underline",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {t("如何获取 NFT")} <span aria-hidden="true">↗</span>
                  </a>
                ) : wallet &&
                  typeof stakedNftId === "bigint" &&
                  locker &&
                  isAddress(locker) ? (
                  <StakedNftPreview
                    key={`${claimKey}:${locker}:${stakedNftId}`}
                    publicClient={publicClient}
                    locker={locker}
                    tokenId={stakedNftId}
                    blockNumber={wallet.blockNumber}
                    renderTrigger={(open) => (
                      <WalletAction
                        type="button"
                        aria-haspopup="dialog"
                        aria-label={t(
                          "查看质押 NFT {0} 的图片",
                          stakedNftLabel,
                        )}
                        onClick={open}
                      >
                        {stakedNftLabel} <span aria-hidden="true">↗</span>
                      </WalletAction>
                    )}
                  />
                ) : !ended && stakedNftId === null && !nftAvailability ? (
                  "—"
                ) : (
                  stakedNftLabel
                )}
                {account &&
                  locker &&
                  (typeof stakedNftId === "bigint" ||
                    (!ended &&
                      stakedNftId === null &&
                      (nftAvailability === "held" ||
                        nftAvailability === "available"))) &&
                  (manual ? (
                    aipro ? (
                      <LocalStake
                        player={account}
                        locker={locker as Address}
                        token={aipro as Address}
                        staked={stakedNftId}
                        refresh={refresh}
                        purchase={nftAvailability === "available"}
                      />
                    ) : (
                      <span>{t("链上 DFXStar 配置未完成")}</span>
                    )
                  ) : (
                    <WalletAction
                      type="button"
                      onClick={() =>
                        copyOrder(
                          `请核对 BSC World ${worldAddress}、钱包 ${account} 和保管合约 ${locker}，${typeof stakedNftId === "bigint" ? "取回 NFT #" + stakedNftId + "，矿池份额将清零，已赚奖励保留" : nftAvailability === "available" ? "预览购买一枚本局 NFT，优先检查铸造资格，无法铸造时检查 AMM，列出报价后等待确认" : "用当前游戏玩家的主钱包地址作为质押地址，预览质押一枚本局 NFT，确认后执行"}。`,
                          t("已复制 NFT 操作指令"),
                        )
                      }
                    >
                      {typeof stakedNftId === "bigint"
                        ? t("复制取回指令")
                        : nftAvailability === "available"
                          ? t("复制购买指令")
                          : t("复制质押指令")}
                    </WalletAction>
                  ))}
              </WalletNftDetails>
            </WalletDetails>
            {currentRead?.failed && (
              <WalletReadError role="status">
                {t("链上资产读取失败")}
              </WalletReadError>
            )}
            <AssetButtons>
              <OpenButton
                type="button"
                data-guide-target="owned-planets"
                aria-expanded={planetsOpen}
                onClick={() => {
                  closePanels();
                  setPlanetsOpen(!planetsOpen);
                }}
              >
                <AssetValue>{whole(facts.planetCount)}</AssetValue>
                <AssetLabel>{t("我的星球")}</AssetLabel>
              </OpenButton>
              <OpenButton
                type="button"
                aria-expanded={revealedOpen}
                onClick={() => {
                  closePanels();
                  setRevealedOpen(!revealedOpen);
                }}
              >
                <AssetValue>{whole(revealedEntities.length)}</AssetValue>
                <AssetLabel>{t("公开星球")}</AssetLabel>
                {unreadRevealed && (
                  <UnreadDot role="img" aria-label={t("有新的公开星球")} />
                )}
              </OpenButton>
              <OpenButton
                type="button"
                aria-expanded={artifactsOpen}
                onClick={() => {
                  closePanels();
                  setArtifactsOpen(!artifactsOpen);
                }}
              >
                <AssetValue>
                  {finalArtifacts.checking || finalArtifacts.failed
                    ? "—"
                    : whole(finalArtifacts.rows.length)}
                </AssetValue>
                <AssetLabel>{t("神器")}</AssetLabel>
              </OpenButton>
              <OpenButton
                type="button"
                aria-haspopup="dialog"
                aria-expanded={guildOpen}
                onClick={openGuild}
              >
                <AssetValue title={guild.guildId ? guild.name : undefined}>
                  {guild.guildId ? guild.name : noGuildLabel}
                </AssetValue>
                <AssetLabel>{t("公会")}</AssetLabel>
                {unreadGuildInvites && (
                  <UnreadDot role="img" aria-label={t("有新的公会邀请")} />
                )}
              </OpenButton>
            </AssetButtons>
            <CombatStats>
              <dt>{t("分数")}</dt>
              <ScoreValue>
                {facts.score === undefined ? (
                  whole(facts.score)
                ) : (
                  <RippleText text={whole(facts.score)} />
                )}
              </ScoreValue>
              <dt title={t("累计摧毁的敌方人口")}>{t("击杀")}</dt>
              <ScoreValue
                title={
                  kills?.pending
                    ? t(
                        "含已抵达、待链上结算的预计击杀 {0}",
                        formatUnits(kills.pending, 3),
                      )
                    : undefined
                }
              >
                {kills ? (
                  <RippleText text={kills.total.toLocaleString("zh-CN")} />
                ) : (
                  "..."
                )}
              </ScoreValue>
            </CombatStats>
            <InfoGroup role="group" aria-label={t("银和材料")}>
              <SilverLine>
                <span>{t("银")}</span>
                <span>{whole(facts.silver)}</span>
              </SilverLine>
              {facts.materials.length === 0 ? (
                <ResourceLine>
                  <span>{t("材料")}</span>
                  <span>{t("无")}</span>
                </ResourceLine>
              ) : (
                facts.materials.map((material) => (
                  <ResourceLine
                    key={material.id}
                    style={{ color: getMaterialColor(material.id) }}
                  >
                    <span>{material.name}</span>
                    <span>
                      {whole(material.amount)}
                      <MaterialMultiplier title={t("提取积分倍率")}>
                        ×{getMaterialScoreMultiplier(material.id)}
                      </MaterialMultiplier>
                    </span>
                  </ResourceLine>
                ))
              )}
            </InfoGroup>
          </PanelBody>
        )}
      </Panel>
      {helpOpen && <HelpPane onClose={() => setHelpOpen(false)} />}
      {account && planetsOpen && (
        <OwnedPlanetsPanel
          key={playerScope}
          shortcuts={planetShortcuts}
          onClose={() => setPlanetsOpen(false)}
        />
      )}
      {revealedOpen && (
        <RevealedPlanetsPanel
          planets={revealedPlanets}
          onClose={closeRevealed}
        />
      )}
      {artifactsOpen && (
        <OwnedArtifactsPanel
          artifacts={finalArtifacts.rows}
          ended={!!ended}
          checking={finalArtifacts.checking}
          failed={finalArtifacts.failed}
          retry={finalArtifacts.retry}
          onClose={() => setArtifactsOpen(false)}
        />
      )}
      {guildOpen && (
        <GuildOrderPanel
          key={claimKey}
          account={account}
          guild={guild}
          tick={tick}
          balance={wallet?.native.amount}
          onClose={() => setGuildOpen(false)}
        />
      )}
      {junkBuyOpen && (
        <BuyJunkOrderPanel
          junkLimit={facts.junkLimit}
          onCopy={(text, label) => copyOrder(text, label, "buy-junk")}
          onClose={() => setJunkBuyOpen(false)}
        />
      )}
      {!homeReady && (
        <HomeNotice>
          {t(
            "家还没有初始化。请让 agent 先注册并出生，写好 homeLocations.json 之后，这一页会自动定位到家。",
          )}
        </HomeNotice>
      )}
    </>
  );
}
