import {
  buySilverWithMainWallet,
  handleMainWalletError,
  silverPurchaseAction,
} from "@backend/BrowserWallet/mainWalletActions";
import { submitBrowserOrder } from "@backend/BrowserWallet/orders";
import { localGame } from "@backend/BrowserWallet/tagai";
import { EMPTY_ADDRESS } from "@df/constants";
import { isLocatable } from "@df/gamelogic";
import { getPlanetName } from "@df/procedural";
import { quoteSilverPurchase } from "@df/silverMarket";
import type { EthAddress, LocatablePlanet, Materials } from "@df/types";
import { PlanetType, Setting } from "@df/types";
import { OrderSpinner } from "@frontend/Components/OrderSpinner";
import { t } from "@frontend/i18n/locale";
import { useComponentValue } from "@latticexyz/react";
import { singletonEntity } from "@latticexyz/store-sync/recs";
import { useMUD } from "@mud/MUDContext";
import { useEffect, useLayoutEffect, useState } from "react";
import styled from "styled-components";

import {
  copyText,
  formatAddJunkOrder,
  formatBuySilverOrder,
  formatClearJunkOrder,
  formatFindArtifactOrder,
  formatUpgradeOrder,
} from "../../Backend/GameLogic/moveOrder";
import { getPlanetMaxRank } from "../../Backend/Utils/Utils";
import { PlanetArtifactUse } from "../Components/ArtifactUseActions";
import { BatchWithdrawal } from "../Components/BatchWithdrawal";
import { MATERIAL_NAME } from "../Components/OwnedPlanetsPanel";
import { PlanetShortcutInput } from "../Components/PlanetShortcutInput";
import { shortAddress } from "../Pages/homeLeaderboard";
import {
  mapPanel,
  PanelBody,
  PlanetCoords as Coords,
  PlanetName as Name,
  PlanetSection,
  PlanetSectionTitle as SectionTitle,
} from "../Styles/mapPanel";
import {
  useAccount,
  usePlayer,
  useSelectedPlanet,
  useUIManager,
} from "../Utils/AppHooks";
import { useNumberSetting } from "../Utils/SettingsHooks";
import { DFZIndex } from "../Utils/constants";
import { useEmitterSubscribe } from "../Utils/EmitterHooks";
import UIEmitter, { UIEmitterEvent } from "../Utils/UIEmitter";
import { useBrowserMode, useBrowserPending } from "../Utils/useBrowserMode";
import type { PlanetShortcutControls } from "../Utils/usePlanetShortcuts";
import {
  DestroyedLabel,
  PlanetCard,
  PlanetCardMetadata,
} from "../Views/PlanetCard";
import { getMaterialColor } from "./PlanetMaterialsPane";
import { shouldShowSidePaneOwner } from "./planetOwnerDisplay";

const STATUS_SELECTOR = "[data-status-stack]";
const PANEL_GAP = 8;
const DEFAULT_TOP = 72;

// 坐标按原值显示，最多两位小数，避免四舍五入把邻近的星球看成同一个点。
function formatCoord(value: number): string {
  if (!Number.isFinite(value)) return "-";
  return value.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
}

// 和拖动复制时的计算一致：能量最多按 98% 派，并且至少留 1 点。
function departureEnergy(current: number, percent: number): number {
  const capped = Math.min(percent, 98);
  let amount = Math.floor((current * capped) / 100);
  if (amount >= current) {
    amount = Math.max(0, current - 1);
  }
  return amount;
}

function departureSilver(planet: LocatablePlanet, percent: number): number {
  let used = percent;
  if (
    used > 98 &&
    planet.planetType === PlanetType.SILVER_MINE &&
    planet.silver < planet.silverCap
  ) {
    used = 98;
  }
  return Math.floor((planet.silver * used) / 100);
}

function heldMaterials(planet: LocatablePlanet): Materials[] {
  return (planet.materials ?? []).filter(
    (material) =>
      material &&
      material.materialId !== 0 &&
      Number(material.materialAmount) > 0,
  );
}

function materialName(materialId: number): string {
  return MATERIAL_NAME[materialId] ?? t("材料{0}", materialId);
}

function portion(current: number, percent: number): number {
  return Math.floor((Number(current) * clampPercent(percent)) / 100);
}

function DepartureSliders({ planet }: { planet: LocatablePlanet }) {
  const uiManager = useUIManager();
  const [energyPercent, setEnergyPercent] = useState(50);
  const [silverPercent, setSilverPercent] = useState(0);
  const [carryPercents, setCarryPercents] = useState<Record<number, number>>(
    {},
  );
  const materials = heldMaterials(planet);
  const materialKey = materials
    .map((material) => material.materialId)
    .join(",");
  const isRip = planet.planetType === PlanetType.TRADING_POST;

  // 只在换星球或材料种类变化时读回比例，避免能量刷新把滑条打回零。
  useEffect(() => {
    setEnergyPercent(uiManager.getForcesSending(planet.locationId));
    setSilverPercent(uiManager.getSilverSending(planet.locationId));
    const next: Record<number, number> = {};
    for (const material of heldMaterials(planet)) {
      next[material.materialId] = uiManager.getMaterialSending(
        planet.locationId,
        material.materialId,
      );
    }
    setCarryPercents(next);
  }, [planet.locationId, materialKey, uiManager]);

  // 选中星球时改了默认派遣能量，滑条要跟着变；单独调过的星球仍读回自己的比例。
  const [defaultEnergy] = useNumberSetting(
    uiManager,
    Setting.PlanetDefaultEnergyLevelToSend,
  );
  useEffect(() => {
    setEnergyPercent(uiManager.getForcesSending(planet.locationId));
  }, [defaultEnergy, planet.locationId, uiManager]);

  if (!uiManager.canLaunchFrom(planet)) {
    return null;
  }

  const setEnergy = (percent: number) => {
    const next = clampPercent(percent);
    setEnergyPercent(next);
    uiManager.setForcesSending(planet.locationId, next);
  };
  const setSilver = (percent: number) => {
    const next = clampPercent(percent);
    setSilverPercent(next);
    uiManager.setSilverSending(planet.locationId, next);
  };
  const setCarry = (materialId: number, percent: number) => {
    const next = clampPercent(percent);
    setCarryPercents((current) => ({ ...current, [materialId]: next }));
    uiManager.setMaterialSending(planet.locationId, materialId, next);
  };

  return (
    <>
      <PlanetSection>
        <TierLine>
          <SectionTitle>{t("出发配置")}</SectionTitle>
          <Amount>{t("派出 / 可用")}</Amount>
        </TierLine>
        <div data-guide-target="departure-energy">
          <PercentRow
            label={t("出发能量")}
            percent={energyPercent}
            amount={departureEnergy(planet.energy, energyPercent)}
            availableAmount={departureEnergy(planet.energy, 100)}
            onChange={setEnergy}
          />
        </div>
        {planet.silver > 0 && (
          <PercentRow
            label={t("出发银")}
            percent={silverPercent}
            amount={departureSilver(planet, silverPercent)}
            availableAmount={departureSilver(planet, 100)}
            onChange={setSilver}
          />
        )}
        {planet.planetType === PlanetType.SILVER_MINE && planet.silver > 0 && (
          <Amount>
            {t(
              "银矿上的银要先用出发银拖到自己的时空裂隙。银到达后，打开那颗裂隙，提取银即可换分。",
            )}
          </Amount>
        )}
        {materials.length > 0 && (
          <Cargo>
            {materials.map((material) => (
              <PercentRow
                key={material.materialId}
                label={materialName(material.materialId)}
                color={getMaterialColor(material.materialId)}
                percent={carryPercents[material.materialId] ?? 0}
                amount={portion(
                  material.materialAmount,
                  carryPercents[material.materialId] ?? 0,
                )}
                availableAmount={portion(material.materialAmount, 100)}
                onChange={(percent) => setCarry(material.materialId, percent)}
              />
            ))}
          </Cargo>
        )}
      </PlanetSection>
      {isRip && <BatchWithdrawal key={planet.locationId} planet={planet} />}
    </>
  );
}

function clampPercent(percent: number): number {
  if (!Number.isFinite(percent)) return 0;
  return Math.max(0, Math.min(100, Math.round(percent)));
}

function PercentRow({
  label,
  percent,
  amount,
  availableAmount,
  onChange,
  color,
}: {
  label: string;
  percent: number;
  amount: number;
  availableAmount: number;
  onChange: (percent: number) => void;
  // 和星球上直接显示的材料数字用同一种颜色。
  color?: string;
}) {
  return (
    <Row>
      <RowLabel>
        <span>
          {color && <Dot $color={color} />}
          {label}
        </span>
        <span>
          {amount.toLocaleString("zh-CN")}{" "}
          <em>/ {availableAmount.toLocaleString("zh-CN")}</em>
        </span>
      </RowLabel>
      <Controls>
        <Step
          type="button"
          aria-label={t("减少{0}", label)}
          onClick={() => onChange(percent - 1)}
        >
          −
        </Step>
        <Range
          type="range"
          aria-label={label}
          aria-valuetext={percent + "%"}
          min={0}
          max={100}
          value={percent}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <Step
          type="button"
          aria-label={t("增加{0}", label)}
          onClick={() => onChange(percent + 1)}
        >
          +
        </Step>
        <output>{percent}%</output>
      </Controls>
    </Row>
  );
}

function sameAddress(left?: string, right?: string): boolean {
  return !!left && !!right && left.toLowerCase() === right.toLowerCase();
}

function configuredAddress(value: unknown): string | undefined {
  if (typeof value !== "string" || value === EMPTY_ADDRESS) return undefined;
  return value;
}

const UPGRADE_BRANCHES = [
  { name: t("防御"), index: 0, rangeTimes: 0, speedTimes: 0, defenseTimes: 1 },
  { name: t("射程"), index: 1, rangeTimes: 1, speedTimes: 0, defenseTimes: 0 },
  { name: t("速度"), index: 2, rangeTimes: 0, speedTimes: 1, defenseTimes: 0 },
] as const;

const MAX_BRANCH_LEVEL = 4;

function nextUpgradeSilver(planet: LocatablePlanet): number {
  const total = planet.upgradeState.reduce((sum, level) => sum + level, 0);
  return Math.floor((total + 1) * 0.2 * planet.silverCap);
}

/**
 * 普通星球银够下一档时，可以复制射程、速度或防御的升级。
 */
function UpgradeCopy({ planet }: { planet: LocatablePlanet }) {
  const pending = useBrowserPending();
  const uiManager = useUIManager();
  const canOperate = uiManager.canLaunchFrom(planet);
  const junkReady = sameAddress(planet.junkOwner, planet.owner);
  const canUpgrade =
    canOperate &&
    junkReady &&
    planet.planetType === PlanetType.PLANET &&
    planet.planetLevel > 0 &&
    !planet.destroyed &&
    !planet.frozen;
  if (!canUpgrade) return null;

  const total = planet.upgradeState.reduce((sum, level) => sum + level, 0);
  const maxRank = getPlanetMaxRank(planet);
  const planetFull = total >= maxRank;
  const silverNeeded = nextUpgradeSilver(planet);
  const enoughSilver = planet.silver >= silverNeeded;
  const copyUpgrade = (branch: (typeof UPGRADE_BRANCHES)[number]) => {
    if (
      planetFull ||
      !enoughSilver ||
      planet.upgradeState[branch.index] >= MAX_BRANCH_LEVEL
    ) {
      return;
    }
    const text = formatUpgradeOrder({
      planetId: planet.locationId,
      rangeTimes: branch.rangeTimes,
      speedTimes: branch.speedTimes,
      defenseTimes: branch.defenseTimes,
      entryFeeWei: uiManager.getGameManager().getTransactionFee(),
    });
    if (
      submitBrowserOrder(
        uiManager,
        text,
        `upgrade:${planet.locationId}:${branch.index}`,
      )
    )
      return;
    void copyText(text).then((copied) => {
      UIEmitter.getInstance().emit(UIEmitterEvent.MoveOrderCopied, {
        text,
        copied,
        kind: "upgrade",
        label: t("已复制升级单，直接粘贴给 agent"),
      });
    });
  };

  return (
    <PlanetSection data-guide-target="upgrade">
      <SectionTitle>{t("升级")}</SectionTitle>
      {planetFull ? (
        <Amount>{t("已满级")}</Amount>
      ) : (
        <Amount>
          {t("下一档需要")} {silverNeeded.toLocaleString("zh-CN")} {t("银")}
          {enoughSilver
            ? ""
            : t(
                "，还差 {0}",
                (silverNeeded - planet.silver).toLocaleString("zh-CN"),
              )}
        </Amount>
      )}
      {/* 升满后仍列出每一项的等级，避免只剩一句“已经满了”。 */}
      {UPGRADE_BRANCHES.map((branch) => {
        const level = planet.upgradeState[branch.index] ?? 0;
        const branchFull = level >= MAX_BRANCH_LEVEL || planetFull;
        return (
          <TierLine key={branch.name}>
            <TierPrice>
              {branch.name} {level}/{MAX_BRANCH_LEVEL}
            </TierPrice>
            <CopyScore
              type="button"
              disabled={!enoughSilver || branchFull}
              aria-busy={
                pending === `upgrade:${planet.locationId}:${branch.index}`
              }
              onClick={() => copyUpgrade(branch)}
            >
              {pending === `upgrade:${planet.locationId}:${branch.index}` ? (
                <OrderSpinner />
              ) : branchFull ? (
                t("已满")
              ) : (
                t("升级")
              )}
            </CopyScore>
          </TierLine>
        );
      })}
    </PlanetSection>
  );
}

/**
 * 自己占领的星球可以复制登记和清除。清除自己的星球会把它放弃。
 */
function JunkCopy({ planet }: { planet: LocatablePlanet }) {
  const pending = useBrowserPending();
  const uiManager = useUIManager();
  const account = useAccount(uiManager);
  const owned = sameAddress(planet.owner, account);
  const junkIsMine = sameAddress(planet.junkOwner, account);
  if (!owned && !junkIsMine) return null;
  const copyAdd = () => {
    const hashConfig = uiManager.getHashConfig();
    const text = formatAddJunkOrder({
      bls: hashConfig.bls,
      planetId: planet.locationId,
      x: planet.location.coords.x,
      y: planet.location.coords.y,
      biomebase: planet.location.biomebase,
      planetHashKey: hashConfig.planetHashKey,
      biomebaseKey: hashConfig.biomebaseKey,
      scale: hashConfig.perlinLengthScale,
      mirrorX: hashConfig.perlinMirrorX,
      mirrorY: hashConfig.perlinMirrorY,
      entryFeeWei: uiManager.getGameManager().getTransactionFee(),
    });
    if (submitBrowserOrder(uiManager, text, `junk:${planet.locationId}`))
      return;
    void copyText(text).then((copied) => {
      UIEmitter.getInstance().emit(UIEmitterEvent.MoveOrderCopied, {
        text,
        copied,
        kind: "add-junk",
        label: t("已复制登记单，直接粘贴给 agent"),
      });
    });
  };
  const copyClear = () => {
    if (!junkIsMine) return;
    const text = formatClearJunkOrder({
      planetId: planet.locationId,
      ownsPlanet: owned,
      entryFeeWei: uiManager.getGameManager().getTransactionFee(),
    });
    if (submitBrowserOrder(uiManager, text, "clear:" + planet.locationId))
      return;
    void copyText(text).then((copied) => {
      UIEmitter.getInstance().emit(UIEmitterEvent.MoveOrderCopied, {
        text,
        copied,
        label: t("已复制清除单，直接粘贴给 agent"),
      });
    });
  };

  return (
    <PlanetSection>
      <TierLine>
        <SectionTitle>{t("垃圾配额")}</SectionTitle>
        <Amount>{junkIsMine ? t("已经登记") : t("占领后还没登记")}</Amount>
      </TierLine>
      <TierLine>
        <TierPrice>
          {!junkIsMine
            ? t("垃圾不在自己名下")
            : owned
              ? t("放弃星球并清零升级")
              : t("取消登记可退回垃圾配额")}
        </TierPrice>
        {!junkIsMine ? (
          <CopyScore
            type="button"
            data-guide-target={junkIsMine ? undefined : "add-junk"}
            aria-busy={pending === `junk:${planet.locationId}`}
            onClick={copyAdd}
          >
            {pending === `junk:${planet.locationId}` ? (
              <OrderSpinner />
            ) : (
              t("登记")
            )}
          </CopyScore>
        ) : (
          <CopyScore
            type="button"
            aria-busy={pending === "clear:" + planet.locationId}
            onClick={copyClear}
          >
            {pending === "clear:" + planet.locationId ? (
              <OrderSpinner />
            ) : (
              t("取消登记")
            )}
          </CopyScore>
        )}
      </TierLine>
    </PlanetSection>
  );
}

function artifactCopyHint(
  junkIsMine: boolean,
  phase: "found" | "find" | "prospect-then-find",
): string {
  if (!junkIsMine) return t("先登记垃圾配额");
  if (phase === "find") return t("勘探窗口还开着，这次只发现");
  return t("先勘探，上链后立刻发现");
}

// 合约的发现窗口是勘探区块到其后 256 个区块，两端都算。过了才能重新勘探。
function artifactPhase(
  planet: LocatablePlanet,
  blockNumber: number | undefined,
): "found" | "find" | "prospect-then-find" {
  if (planet.hasTriedFindingArtifact) {
    return "found";
  }
  const prospectedAt = planet.prospectedBlockNumber;
  if (
    prospectedAt &&
    blockNumber !== undefined &&
    blockNumber <= prospectedAt + 256
  ) {
    return "find";
  }
  return "prospect-then-find";
}

/**
 * 自己的铸造厂复制获得神器。页面不签名，agent 先勘探再发现。
 */
function ArtifactCopy({ planet }: { planet: LocatablePlanet }) {
  const uiManager = useUIManager();
  const direct = useBrowserMode();
  const pending = useBrowserPending();
  const [blockNumber, setBlockNumber] = useState<number>();
  const blocks = uiManager.getEthConnection().blockNumber$;
  useEmitterSubscribe(blocks, setBlockNumber, [blocks]);
  if (planet.planetType !== PlanetType.RUINS) return null;
  if (!uiManager.canLaunchFrom(planet)) return null;
  if (planet.destroyed || planet.frozen) return null;

  const junkIsMine = sameAddress(planet.junkOwner, planet.owner);
  const phase = artifactPhase(planet, blockNumber);
  const copyArtifact = () => {
    if (!junkIsMine || phase === "found") return;
    const hashConfig = uiManager.getHashConfig();
    const text = formatFindArtifactOrder({
      bls: hashConfig.bls,
      planetId: planet.locationId,
      x: planet.location.coords.x,
      y: planet.location.coords.y,
      biomebase: planet.location.biomebase,
      planetHashKey: hashConfig.planetHashKey,
      biomebaseKey: hashConfig.biomebaseKey,
      scale: hashConfig.perlinLengthScale,
      mirrorX: hashConfig.perlinMirrorX,
      mirrorY: hashConfig.perlinMirrorY,
      phase,
      entryFeeWei: uiManager.getGameManager().getTransactionFee(),
    });
    if (submitBrowserOrder(uiManager, text, `find:${planet.locationId}`))
      return;
    void copyText(text).then((copied) => {
      UIEmitter.getInstance().emit(UIEmitterEvent.MoveOrderCopied, {
        text,
        copied,
        label: t("已复制神器单，直接粘贴给 agent"),
      });
    });
  };

  return (
    <PlanetSection>
      <SectionTitle>{t("神器")}</SectionTitle>
      {phase === "found" ? (
        <Amount>{t("已经发现过神器")}</Amount>
      ) : (
        <TierLine>
          <TierPrice>{artifactCopyHint(junkIsMine, phase)}</TierPrice>
          <CopyScore
            type="button"
            disabled={!junkIsMine}
            aria-busy={pending === `find:${planet.locationId}`}
            onClick={copyArtifact}
          >
            {pending === `find:${planet.locationId}` ? (
              <OrderSpinner />
            ) : direct ? (
              t("获得神器")
            ) : (
              t("复制获得神器")
            )}
          </CopyScore>
        </TierLine>
      )}
    </PlanetSection>
  );
}

function SilverBuyCopy({ planet }: { planet: LocatablePlanet }) {
  const pending = useBrowserPending();
  const uiManager = useUIManager();
  const gameManager = uiManager.getGameManager();
  const account = useAccount(uiManager);
  const {
    network: { publicClient, worldAddress: syncedWorldAddress },
    components: { DFXStarConfig, SilverFrontier, SilverPrice },
  } = useMUD();
  const worldAddress = gameManager.getContractAddress();
  const config = useComponentValue(DFXStarConfig, singletonEntity);
  const frontier =
    useComponentValue(SilverFrontier, singletonEntity)?.level ?? 0;
  const bps =
    useComponentValue(SilverPrice, singletonEntity)?.silverPriceBps ?? 0;
  const paymentToken = configuredAddress(config?.paymentToken);
  const buySilverSystem = configuredAddress(config?.buySilverSystem);
  const canBuy =
    sameAddress(worldAddress, syncedWorldAddress) &&
    planet.planetType !== PlanetType.TRADING_POST &&
    planet.planetLevel >= 1 &&
    planet.addJunkTick > 0 &&
    !planet.destroyed &&
    !planet.frozen &&
    sameAddress(planet.owner, account) &&
    sameAddress(planet.junkOwner, account) &&
    !!paymentToken &&
    !!buySilverSystem;
  const quotes = [0, 1, 2, 3].flatMap((tier) => {
    const quote = quoteSilverPurchase(planet.planetLevel, tier, frontier, bps);
    return quote ? [{ tier, quote }] : [];
  });

  if (!canBuy || quotes.length !== 4 || !paymentToken || !buySilverSystem) {
    return null;
  }

  const copyTier = (tier: number) => {
    const quote = quotes.find((item) => item.tier === tier)?.quote;
    if (!quote || planet.silver + quote.silverDisplay > planet.silverCap) {
      return;
    }
    const input = {
      deadline: gameManager.getSilverPurchaseDeadline(),
      chainId: publicClient.chain.id,
      worldAddress,
      planetId: planet.locationId,
      tier,
      priceWhole: quote.priceWhole,
      priceWei: quote.priceWei,
      silverDisplay: quote.silverDisplay,
      paymentToken,
      buySilverSystem,
      entryFeeWei: gameManager.getTransactionFee(),
    };
    if (localGame) {
      void buySilverWithMainWallet(account, input).catch(handleMainWalletError);
      return;
    }
    const text = formatBuySilverOrder(input);
    void copyText(text).then((copied) => {
      UIEmitter.getInstance().emit(UIEmitterEvent.MoveOrderCopied, {
        text,
        copied,
        kind: "buy-silver",
        label: t("已复制购银单，直接粘贴给 agent"),
      });
    });
  };

  return (
    <PlanetSection data-guide-target="buy-silver">
      <SectionTitle>{t("购买银")}</SectionTitle>
      {/* 档位按钮已显示成交价；倍率、报价规则和资金去向留给文档。 */}
      <SilverTiers>
        {quotes.map(({ tier, quote }) => {
          const overCap =
            planet.silver + quote.silverDisplay > planet.silverCap;
          const loading =
            localGame &&
            pending === silverPurchaseAction(planet.locationId, tier);
          return (
            <SilverTierButton
              key={tier}
              type="button"
              disabled={overCap || (localGame && !!pending)}
              aria-busy={loading}
              title={
                overCap ? t("容量不足") : localGame ? t("购买") : t("复制购买")
              }
              onClick={() => copyTier(tier)}
            >
              <SilverTierAmount>
                {quote.silverDisplay.toLocaleString("zh-CN")} {t("银")}
              </SilverTierAmount>
              <SilverTierCost>
                {loading ? (
                  <OrderSpinner />
                ) : (
                  <>
                    {quote.priceWhole.toLocaleString("zh-CN")}{" "}
                    {paymentToken.toLowerCase() ===
                    "0x935fb3d106c259840d4abe96351867fb63123333"
                      ? "Starship"
                      : "AIPRO"}
                  </>
                )}
              </SilverTierCost>
            </SilverTierButton>
          );
        })}
      </SilverTiers>
    </PlanetSection>
  );
}

/**
 * 固定框里的 owner 行，自己的星球可在地址旁设置快捷键。
 */
function PlanetOwner({
  owner,
  onCopy,
  children,
}: {
  owner: EthAddress;
  onCopy: (address: string) => void;
  children?: React.ReactNode;
}) {
  const uiManager = useUIManager();
  const name = usePlayer(uiManager, owner).value?.name?.trim();

  return (
    <Owner data-planet-owner={owner}>
      <span>{t("拥有者")}</span>
      {name ? <strong>{name}</strong> : null}
      <OwnerAddress title={owner}>{shortAddress(owner)}</OwnerAddress>
      <CopyCoordButton
        type="button"
        title={t("点击复制地址")}
        aria-label={t("点击复制地址")}
        onClick={() => onCopy(owner)}
      >
        <CopyCoordIcon />
      </CopyCoordButton>
      {children}
    </Owner>
  );
}

export function PlanetShortcutButton({
  planet,
  shortcuts,
}: {
  planet: LocatablePlanet;
  shortcuts: PlanetShortcutControls;
}) {
  const [editing, setEditing] = useState(false);
  const key = shortcuts.bindings[planet.locationId]?.toUpperCase();
  if (editing) {
    return (
      <PlanetShortcutInput
        planet={planet}
        shortcuts={shortcuts}
        editing
        onFinish={() => setEditing(false)}
      />
    );
  }
  return (
    <CopyHashButton type="button" onClick={() => setEditing(true)}>
      {key ? t("快捷键 {0}", key) : t("设置快捷键")}
    </CopyHashButton>
  );
}

/**
 * 点中星球后固定在屏幕右边，排在右上角游戏信息的下面。
 */
export function SelectedPlanetSidePane({
  shortcuts,
}: {
  shortcuts: PlanetShortcutControls;
}) {
  const uiManager = useUIManager();
  const planet = useSelectedPlanet(uiManager);
  const selected = planet.value;
  const account = useAccount(uiManager);
  const [top, setTop] = useState(DEFAULT_TOP);

  // 游戏信息的行数会变，量它的底边，避免星球详情盖住它。
  useLayoutEffect(() => {
    const panel = document.querySelector(STATUS_SELECTOR);
    if (!(panel instanceof HTMLElement)) {
      setTop(DEFAULT_TOP);
      return;
    }
    const place = () => {
      setTop(Math.round(panel.getBoundingClientRect().bottom) + PANEL_GAP);
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(panel);
    return () => observer.disconnect();
  }, []);

  if (!selected || !isLocatable(selected)) return null;

  const { x, y } = selected.location.coords;
  const canSetShortcut =
    !selected.destroyed &&
    selected.owner.toLowerCase() !== EMPTY_ADDRESS &&
    sameAddress(selected.owner, account);
  const showOwner =
    canSetShortcut || shouldShowSidePaneOwner(selected.owner, account);
  const copyIdentity = (text: string, label: string) => {
    void copyText(text).then((copied) => {
      UIEmitter.getInstance().emit(UIEmitterEvent.MoveOrderCopied, {
        text,
        copied,
        label,
      });
    });
  };

  return (
    <Side $top={top} data-guide-panel="planet-details">
      <PlanetHeader>
        <Name>
          {getPlanetName(selected)}
          {selected.destroyed && (
            <DestroyedLabel role="status">{t("已被摧毁")}</DestroyedLabel>
          )}
        </Name>
        <PlanetCardMetadata planet={selected} />
        <Coords style={showOwner ? { marginBottom: 4 } : undefined}>
          <span>
            {t("坐标")} {formatCoord(x)}, {formatCoord(y)}
          </span>
          <CopyCoordButton
            type="button"
            title={t("复制坐标")}
            aria-label={t("复制坐标")}
            onClick={() =>
              copyIdentity(
                `${formatCoord(x)}, ${formatCoord(y)}`,
                t("已复制坐标"),
              )
            }
          >
            <CopyCoordIcon />
          </CopyCoordButton>
          <CopyHashButton
            type="button"
            title={t("复制星球 Hash")}
            onClick={() =>
              copyIdentity(selected.locationId, t("已复制星球 Hash"))
            }
          >
            {t("复制 Hash")}
          </CopyHashButton>
        </Coords>
        {showOwner && (
          <PlanetOwner
            key={selected.owner}
            owner={selected.owner}
            onCopy={(address) => copyIdentity(address, t("地址已复制"))}
          >
            {canSetShortcut && (
              <PlanetShortcutButton
                key={selected.locationId}
                planet={selected}
                shortcuts={shortcuts}
              />
            )}
          </PlanetOwner>
        )}
      </PlanetHeader>
      <PlanetBody>
        <DepartureSliders planet={selected} />
        <JunkCopy planet={selected} />
        <ArtifactCopy planet={selected} />
        <PlanetArtifactUse planet={selected} />
        <SilverBuyCopy planet={selected} />
        <UpgradeCopy planet={selected} />
        <PlanetSection>
          <SectionTitle>{t("星球数据")}</SectionTitle>
          <PlanetCard planetWrapper={planet} showIdentity={false} />
        </PlanetSection>
      </PlanetBody>
    </Side>
  );
}

const Side = styled.aside<{ $top: number }>`
  position: fixed;
  top: ${(props) => props.$top}px;
  right: 16px;
  z-index: ${DFZIndex.Tooltip};
  width: min(320px, calc(100vw - 32px));
  max-height: calc(100vh - ${(props) => props.$top + 72}px);
  display: flex;
  flex-direction: column;
  padding: 12px;
  box-sizing: border-box;
  pointer-events: auto;
  ${mapPanel}
`;

const PlanetHeader = styled.div`
  flex: none;
`;

const PlanetBody = styled(PanelBody)`
  > section:not(:first-child) {
    margin-top: 8px;
  }
`;

const CopyCoordButton = styled.button`
  display: inline-flex;
  padding: 0;
  color: #78f8df;
  background: transparent;
  border: 0;
  cursor: pointer;
`;

const CopyHashButton = styled(CopyCoordButton)`
  align-items: center;
  padding: 2px 5px;
  border: 1px solid #6169a2;
  border-radius: 4px;
  font: inherit;
  font-size: 11px;
  white-space: nowrap;

  &:hover {
    background: #21384e;
  }
`;

const Owner = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0 0 10px;
  color: #a4bfcb;
  font-size: 12px;

  strong {
    color: #dceafa;
    font-weight: 700;
  }
`;

const OwnerAddress = styled.span`
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: #78f8df;
`;

function CopyCoordIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <rect
        x="4.5"
        y="4.5"
        width="7"
        height="7"
        fill="none"
        stroke="currentColor"
      />
      <rect
        x="2.5"
        y="2.5"
        width="7"
        height="7"
        fill="#101820"
        stroke="currentColor"
      />
    </svg>
  );
}

const Cargo = styled.div`
  max-height: 196px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: #366075 transparent;
  border-top: 1px solid #264450;
  padding-top: 5px;
  display: grid;
  gap: 5px;
`;

const Row = styled.div`
  display: grid;
  gap: 2px;
`;

const Dot = styled.i<{ $color: string }>`
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin-right: 6px;
  background: ${(props) => props.$color};
  box-shadow: 0 0 0 1px #ffffff38;
`;

const RowLabel = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0 6px;
  font-weight: 600;
  em {
    font-style: normal;
    font-weight: 400;
    color: #a4bfcb;
  }
`;

const Controls = styled.div`
  output {
    color: #77f4dc;
    width: 38px;
    text-align: right;
    font-weight: 600;
  }
  display: flex;
  align-items: center;
  gap: 6px;
`;

const Range = styled.input`
  flex: 1;
  min-width: 0;
  accent-color: #75e5db;
`;

const Step = styled.button`
  width: 24px;
  height: 24px;
  font-size: 16px;
  line-height: 1;
  color: #e8eef7;
  background: #1c3952;
  border: 1px solid #47827f;
  border-radius: 5px;
  cursor: pointer;

  &:hover:not(:disabled) {
    border-color: #8ce3e1;
  }
`;

const Amount = styled.div`
  font-size: 11px;
  color: #a4bfcb;
`;

const TierLine = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
`;

const SilverTiers = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
`;

const SilverTierButton = styled.button`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  min-width: 0;
  padding: 8px;
  color: #e8eef7;
  background: #1c3952;
  border: 1px solid #47827f;
  border-radius: 5px;
  cursor: pointer;

  &:hover:not(:disabled) {
    border-color: #8ce3e1;
  }
  text-align: left;

  &:disabled {
    color: #6d7b8c;
    cursor: default;
  }
`;

const SilverTierAmount = styled.span`
  font-size: 15px;
  font-weight: 700;
  line-height: 1.2;
`;

const SilverTierCost = styled.span`
  font-size: 11px;
  line-height: 1.3;
  color: #78f8df;

  ${SilverTierButton}:disabled & {
    color: #6d7b8c;
  }
`;

const TierPrice = styled.div`
  font-size: 12px;
  line-height: 1.4;
`;

const CopyScore = styled.button`
  padding: 0 8px;
  flex: none;
  height: 28px;
  color: #e8eef7;
  background: #1c3952;
  border: 1px solid #47827f;
  border-radius: 5px;
  cursor: pointer;

  &:hover:not(:disabled) {
    border-color: #8ce3e1;
  }

  &:disabled {
    color: #6d7b8c;
    cursor: default;
  }
`;
