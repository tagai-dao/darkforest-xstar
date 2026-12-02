import { CONTRACT_PRECISION, EMPTY_ADDRESS } from "@df/constants";
import { formatWholeToken, getMaterialScoreMultiplier } from "@df/gamelogic";
import { locationIdFromHexStr } from "@df/serde";
import type { MaterialType, Planet } from "@df/types";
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
import { useUIManager } from "../Utils/AppHooks";
import { getMaterialColor } from "../Utils/materialColor";
import UIEmitter, {
  type GuidedOrderKind,
  UIEmitterEvent,
} from "../Utils/UIEmitter";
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

const Panel = styled.div`
  position: fixed;
  top: 52px;
  right: 16px;
  z-index: 6;
  box-sizing: border-box;
  width: min(288px, calc(100% - 32px));
  padding: 12px 14px;
  background: linear-gradient(155deg, rgb(19 32 51 / 97%), rgb(10 17 29 / 97%));
  border: 1px solid #2b4058;
  border-radius: 9px;
  box-shadow: 0 12px 32px rgb(2 5 12 / 36%);
  color: #dce8f6;
  font-family: system-ui, "PingFang SC", sans-serif;
  font-size: 12px;
  line-height: 1.7;
  font-variant-numeric: tabular-nums;
`;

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
  border: 1px solid #2c435d;
  border-radius: 5px;
  background: #101c2d;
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
  color: #9be7ff;
  font: inherit;
  cursor: pointer;
  text-decoration: underline;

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
  color: #9be7ff;
  font: inherit;
  cursor: pointer;
  text-decoration: underline;
`;

const ClaimButton = styled.button`
  background: none;
  border: none;
  padding: 0;
  color: #9be7ff;
  font: inherit;
  cursor: pointer;
  text-decoration: underline;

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
    outline: 1px solid #9be7ff;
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
  border: 1px solid #344966;
  border-radius: 5px;
  background: linear-gradient(120deg, #172941, #111d2c);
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

const KillValue = styled.dd`
  color: #ffbf9b;
  font-weight: 650;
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
  display: grid;
  grid-template-columns: minmax(0, 1fr) 6px;
  grid-template-rows: auto auto;
  align-content: center;
  align-items: center;
  gap: 2px 8px;
  width: 100%;
  min-height: 54px;
  padding: 6px 9px;
  background: #14263b;
  border: 1px solid #2c435d;
  border-radius: 5px;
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
    background: #203b55;
    border-color: #496984;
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
  background: #101c2d;
  border: 1px solid #25394e;
  border-radius: 5px;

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
  kills?: number;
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
    name: MATERIAL_NAME[id] ?? `材料${id}`,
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
  onOpenGuide,
}: {
  homeReady: boolean;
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
  const [planetsOpen, setPlanetsOpen] = useState(false);
  const [revealedOpen, setRevealedOpen] = useState(false);
  const [artifactsOpen, setArtifactsOpen] = useState(false);
  const [guildOpen, setGuildOpen] = useState(false);
  const [junkBuyOpen, setJunkBuyOpen] = useState(false);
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
    components: { DFXStarConfig, GamePassNFT, RevealedPlanet },
  } = useMUD();
  const revealedEntities = useEntityQuery([Has(RevealedPlanet)]);
  const revealedPlanets = useMemo(() => {
    if (!revealedOpen) return [];
    const contracts = uiManager.getGameManager().getContractAPI();
    return revealedEntities.flatMap((entity) => {
      const coords = contracts.getRevealedCoordsByIdIfExists(
        locationIdFromHexStr(entity),
      );
      return coords ? [coords] : [];
    });
  }, [revealedOpen, revealedEntities, uiManager]);
  const closeRevealed = useCallback(() => setRevealedOpen(false), []);
  const star = useComponentValue(DFXStarConfig, singletonEntity);
  const pass = useComponentValue(GamePassNFT, singletonEntity);
  const account = uiManager.getAccount()?.toLowerCase() as Address | undefined;
  const guild = useCurrentGuild(account);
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
  const tokenSymbol = wallet?.aipro?.symbol ?? "游戏代币";
  const tokenBalance = wallet?.aipro
    ? formatWholeToken(wallet.aipro.amount, wallet.aipro.decimals)
    : "—";
  const stakedNftId = wallet?.stakedNftId;
  let stakedNftLabel = "—";
  if (stakedNftId === null) stakedNftLabel = "未质押";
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
        if (!stopped && request === latestRequest) {
          setAccountRead({ key: readKey, snapshot });
        }
      } catch {
        if (!stopped && request === latestRequest) {
          setAccountRead({ key: readKey, failed: true });
        }
      }
    };
    refreshAccount.current = read;
    void read();
    const timer = window.setInterval(() => void read(), 30_000);
    return () => {
      stopped = true;
      refreshAccount.current = undefined;
      window.clearInterval(timer);
    };
  }, [account, aipro, community, locker, pool, publicClient, readKey]);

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

    const request = Symbol();
    claimRequest.current = request;
    setClaimCopy({ key: claimKey, kind });
    const isActiveGame = () =>
      uiManager.getGameManager().getContractAddress().toLowerCase() ===
        worldAddress.toLowerCase() &&
      uiManager.getAccount()?.toLowerCase() === account;

    try {
      if (!isActiveGame())
        throw new RewardClaimQuoteError("当前钱包或 World 已变化，请重试");
      const quote = await readRewardClaimQuote(publicClient, {
        kind,
        worldAddress: worldAddress as Address,
        account,
      });
      if (claimRequest.current !== request) return;
      if (!isActiveGame())
        throw new RewardClaimQuoteError("当前钱包或 World 已变化，请重试");

      if (kind === "game") {
        copyOrder(
          formatClaimRewardsOrder(quote),
          "已复制游戏奖励领取单，直接粘贴给 agent",
          "claim-rewards",
        );
      } else {
        copyOrder(
          formatClaimCommunityOrder(quote),
          "已复制社区奖励领取单，直接粘贴给 agent",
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
              : "无法核对链上领奖信息，请重试",
        });
      }
    } finally {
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
              next.score = Math.floor(player.score / CONTRACT_PRECISION);
            }
            if (player.kills !== undefined) {
              next.kills = Math.floor(player.kills / CONTRACT_PRECISION);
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
        next.kills,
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
      <Panel data-public-status>
        <TitleRow data-expanded={!collapsed}>
          <Title>游戏信息</Title>
          <RefreshButton type="button" disabled={refreshing} onClick={refresh}>
            {refreshing ? "刷新中" : "刷新"}
          </RefreshButton>
          <RefreshButton type="button" onClick={onOpenGuide}>
            新手指引
          </RefreshButton>
          <CollapseButton
            type="button"
            data-guide-target={collapsed ? "expand-status" : undefined}
            aria-expanded={!collapsed}
            onClick={toggleCollapsed}
          >
            {collapsed ? "展开" : "收起"}
          </CollapseButton>
        </TitleRow>
        {!collapsed && (
          <>
            <InfoGroup role="group" aria-label="垃圾额度和奖励">
              <RewardLine>
                <span>垃圾额度</span>
                <span>
                  {whole(facts.junkUsed)} / {whole(facts.junkLimit)}
                </span>
                <ClaimButton
                  type="button"
                  data-guide-target="buy-junk"
                  disabled={facts.junkLimit === undefined}
                  onClick={() => {
                    setPlanetsOpen(false);
                    setArtifactsOpen(false);
                    setRevealedOpen(false);
                    setJunkBuyOpen(true);
                  }}
                >
                  购买
                </ClaimButton>
              </RewardLine>
              <RewardLine data-guide-target="game-rewards">
                <span>游戏奖励</span>
                <span>{reward ? wholeAipro(reward.game) : "..."} AIPRO</span>
                <ClaimButton
                  type="button"
                  data-guide-target="claim-game-rewards"
                  disabled={!canCheckClaim || currentClaim?.kind !== undefined}
                  onClick={() => void copyClaimOrder("game")}
                >
                  {currentClaim?.kind === "game" ? "核对中…" : "领取"}
                </ClaimButton>
              </RewardLine>
              <RewardLine>
                <span>社区奖励</span>
                <span>
                  {reward?.communityPending === undefined
                    ? "..."
                    : wholeAipro(reward.communityPending)}{" "}
                  AIPRO
                </span>
                <ClaimButton
                  type="button"
                  disabled={!canCheckClaim || currentClaim?.kind !== undefined}
                  onClick={() => void copyClaimOrder("community")}
                >
                  {currentClaim?.kind === "community" ? "核对中…" : "领取"}
                </ClaimButton>
              </RewardLine>
              {currentClaim?.error && (
                <div role="alert">{currentClaim.error}</div>
              )}
            </InfoGroup>
            <WalletDetails aria-label="钱包资产">
              <dt>{tokenSymbol} 余额</dt>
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
                    copyLabel="复制交易指令"
                    renderTrigger={(open) => (
                      <WalletAction
                        type="button"
                        aria-haspopup="dialog"
                        aria-label={`${tokenSymbol} 余额 ${tokenBalance}，点击购买`}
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
              <dt>{nativeSymbol} 余额</dt>
              <dd
                title={
                  wallet
                    ? formatUnits(wallet.native.amount, wallet.native.decimals)
                    : undefined
                }
              >
                {wallet ? formatNativeBalance(wallet.native) : "—"}
              </dd>
              <dt>质押 NFT ID</dt>
              <dd>
                {wallet &&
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
                        aria-label={`查看质押 NFT ${stakedNftLabel} 的图片`}
                        onClick={open}
                      >
                        {stakedNftLabel} <span aria-hidden="true">↗</span>
                      </WalletAction>
                    )}
                  />
                ) : (
                  stakedNftLabel
                )}
              </dd>
            </WalletDetails>
            {currentRead?.failed && (
              <WalletReadError role="status">链上资产读取失败</WalletReadError>
            )}
            <AssetButtons>
              <OpenButton
                type="button"
                data-guide-target="owned-planets"
                aria-expanded={planetsOpen}
                onClick={() => {
                  setArtifactsOpen(false);
                  setJunkBuyOpen(false);
                  setRevealedOpen(false);
                  setPlanetsOpen((open) => !open);
                }}
              >
                <AssetValue>{whole(facts.planetCount)}</AssetValue>
                <AssetLabel>我的星球</AssetLabel>
              </OpenButton>
              <OpenButton
                type="button"
                aria-expanded={revealedOpen}
                onClick={() => {
                  setPlanetsOpen(false);
                  setArtifactsOpen(false);
                  setJunkBuyOpen(false);
                  setRevealedOpen((open) => !open);
                }}
              >
                <AssetValue>{whole(revealedEntities.length)}</AssetValue>
                <AssetLabel>公开星球</AssetLabel>
              </OpenButton>
              <OpenButton
                type="button"
                aria-expanded={artifactsOpen}
                onClick={() => {
                  setPlanetsOpen(false);
                  setJunkBuyOpen(false);
                  setRevealedOpen(false);
                  setArtifactsOpen((open) => !open);
                }}
              >
                <AssetValue>{whole(facts.artifacts.length)}</AssetValue>
                <AssetLabel>神器</AssetLabel>
              </OpenButton>
              <OpenButton
                type="button"
                aria-haspopup="dialog"
                aria-expanded={guildOpen}
                onClick={() => {
                  setPlanetsOpen(false);
                  setJunkBuyOpen(false);
                  setRevealedOpen(false);
                  setArtifactsOpen(false);
                  setGuildOpen(true);
                }}
              >
                <AssetValue title={guild.guildId ? guild.name : undefined}>
                  {guild.guildId
                    ? guild.name
                    : guild.ready
                      ? "未加入"
                      : "同步中…"}
                </AssetValue>
                <AssetLabel>公会</AssetLabel>
              </OpenButton>
            </AssetButtons>
            <CombatStats>
              <dt>分数</dt>
              <ScoreValue>
                {facts.score === undefined ? (
                  whole(facts.score)
                ) : (
                  <RippleText text={whole(facts.score)} />
                )}
              </ScoreValue>
              <dt title="累计摧毁的敌方人口">击杀</dt>
              <KillValue>{whole(facts.kills)}</KillValue>
            </CombatStats>
            <InfoGroup role="group" aria-label="银和材料">
              <SilverLine>
                <span>银</span>
                <span>{whole(facts.silver)}</span>
              </SilverLine>
              {facts.materials.length === 0 ? (
                <ResourceLine>
                  <span>材料</span>
                  <span>无</span>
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
                      <MaterialMultiplier title="提取积分倍率">
                        ×{getMaterialScoreMultiplier(material.id)}
                      </MaterialMultiplier>
                    </span>
                  </ResourceLine>
                ))
              )}
            </InfoGroup>
          </>
        )}
      </Panel>
      {planetsOpen && (
        <OwnedPlanetsPanel onClose={() => setPlanetsOpen(false)} />
      )}
      {revealedOpen && (
        <RevealedPlanetsPanel
          planets={revealedPlanets}
          onClose={closeRevealed}
        />
      )}
      {artifactsOpen && (
        <OwnedArtifactsPanel
          artifacts={facts.artifacts}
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
          家还没有初始化。请让 agent 先注册并出生，写好 homeLocations.json
          之后，这一页会自动定位到家。
        </HomeNotice>
      )}
    </>
  );
}
