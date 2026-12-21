import { OrderSpinner } from "@frontend/Components/OrderSpinner";
import { useBrowserMode, useBrowserPending } from "../Utils/useBrowserMode";
import { submitBrowserOrder } from "@backend/BrowserWallet/orders";
import { formatNumber, isLocatable } from "@df/gamelogic";
import { getPlanetName } from "@df/procedural";
import type { QueuedArrival, MaterialType } from "@df/types";
import { TooltipName } from "@df/types";
import { t } from "@frontend/i18n/locale";
import React, { useCallback, useRef, useState } from "react";
import styled from "styled-components";

import {
  copyText,
  formatRevertMoveOrder,
  revertStillInFirstHalf,
} from "../../Backend/GameLogic/moveOrder";
import { ArtifactImage } from "../Components/ArtifactImage";
import { Icon, IconType } from "../Components/Icons";
import {
  getMaterialColor,
  getMaterialIcon,
} from "../Panes/PlanetMaterialsPane";
import { getMaterialTooltipName, TooltipTrigger } from "../Panes/Tooltip";
import { BiomeTextColors } from "../Styles/Colors";
import {
  mapPanel,
  PanelBody,
  PlanetSection,
  PlanetSectionTitle,
} from "../Styles/mapPanel";
import { materialNames } from "../Utils/materialColor";
import { ownedArtifactName } from "./ownedArtifacts";
import { useUIManager } from "../Utils/AppHooks";
import UIEmitter, { UIEmitterEvent } from "../Utils/UIEmitter";

const VoyageCardContainer = styled.section<{ $hover: boolean }>`
  ${mapPanel}
  width:min(352px,calc(100vw - 24px));
  box-sizing: border-box;
  max-height: inherit;
  padding: 12px 14px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  user-select: none;
  font-size: 13px;
  line-height: 1.45;
  ${(p) => p.$hover && "border-color:#62cfcb99;pointer-events:none;"}
`;
const Header = styled.header`
  display: flex;
  align-items: center;
  gap: 10px;
  padding-bottom: 9px;
  border-bottom: 1px solid #374364;
  strong {
    font-size: 16px;
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  small {
    color: #9ab0cd;
    font:
      12px ui-monospace,
      monospace;
    max-width: 42%;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  button {
    border: 1px solid #46567a;
    border-radius: 7px;
    background: #202c4e;
    color: #c9ddfc;
    width: 26px;
    height: 26px;
    line-height: 1;
    cursor: pointer;
    font-size: 19px;
  }
  button:hover {
    color: #85ffe5;
    border-color: #66dfcd;
  }
`;
const Content = styled(PanelBody)`
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding-right: 8px;
`;
const Row = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  min-width: 0;
  color: #abc1d9;
  font-size: 13px;
  b {
    color: #e1ecff;
    font-weight: 600;
  }
`;
const Route = styled.div`
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 6px 12px;
  color: #acbdd9;
  align-items: center;
  b {
    font-weight: 650;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    text-align: right;
  }
`;
const Meter = styled.div`
  position: relative;
  height: 6px;
  border-radius: 8px;
  background: #294459;
  margin: 2px 0 5px;
  span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: linear-gradient(90deg, #589bfd, #6dfbda);
    transition: width 0.24s linear;
  }
  &::after {
    content: "";
    position: absolute;
    top: -2px;
    left: 50%;
    height: 10px;
    width: 2px;
    background: #ffc58c;
    border-radius: 2px;
  }
`;
const Resources = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
`;
const Resource = styled.div`
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 6px 8px;
  min-width: 0;
  .material {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  background: var(--planet-cell);
  border: 1px solid var(--planet-line);
  border-radius: 6px;
  color: #b3cbe1;
  b {
    margin-left: auto;
    color: #eef4ff;
    font-size: 13px;
    white-space: nowrap;
  }
`;
const Recall = styled.footer`
  display: grid;
  gap: 6px;
  small {
    font-size: 12px;
    line-height: 1.5;
    color: #c1cde6;
    text-align: center;
  }
`;
const RevertButton = styled.button`
  padding: 9px 12px;
  cursor: pointer;
  border-radius: 8px;
  border: 1px solid #bf687d;
  font: 650 14px/1.4 system-ui;
  background: #432338;
  color: #ffbacc;
  &:hover:enabled {
    background: #603047;
    border-color: #ffa1b6;
    color: white;
  }
  &:disabled {
    background: #202a45;
    border-color: #39486d;
    color: #95a6c6;
    cursor: not-allowed;
  }
`;

interface SelectedVoyagePaneProps {
  voyage: QueuedArrival & { isMultiple?: boolean; count?: number };
  onClose?: () => void;
  showCloseButton?: boolean;
  fixedPosition?: boolean;
  isHovered?: boolean;
  initialPosition?: { x: number; y: number } | null;
  onPositionChange?: (position: { x: number; y: number }) => void;
}

export function SelectedVoyagePane({
  voyage,
  onClose,
  showCloseButton = true,
  fixedPosition = true,
  isHovered = false,
  initialPosition = null,
  onPositionChange,
}: SelectedVoyagePaneProps) {
  const uiManager = useUIManager();
  const direct = useBrowserMode();
  const cannon = uiManager.localVoyages?.cannons.rarity(voyage);
  const pending = useBrowserPending();

  // Drag and drop state
  const [position, setPosition] = useState<{ x: number; y: number }>(() => {
    if (initialPosition) {
      return initialPosition;
    }
    // Default position (center-right of screen)
    return {
      x: window.innerWidth - 400,
      y: window.innerHeight / 2 - 200,
    };
  });
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  const [, refresh] = useState(0);
  React.useEffect(() => {
    const timer = window.setInterval(() => refresh((n) => n + 1), 500);
    return () => window.clearInterval(timer);
  }, []);
  // Calculate journey progress
  const currentTime = Date.now();
  const departureTime = uiManager.convertTickToMs(voyage.departureTick);
  const arrivalTime = uiManager.convertTickToMs(voyage.arrivalTick);
  const totalJourneyTime = arrivalTime - departureTime;
  const elapsedTime = currentTime - departureTime;
  const progress = Math.max(
    0,
    Math.min(
      100,
      totalJourneyTime > 0 ? (elapsedTime / totalJourneyTime) * 100 : 0,
    ),
  );

  // Calculate time remaining
  const timeRemaining = Math.max(0, arrivalTime - currentTime);
  const timeRemainingSeconds = Math.floor(timeRemaining / 1000);
  const timeRemainingMinutes = Math.floor(timeRemainingSeconds / 60);
  const timeRemainingHours = Math.floor(timeRemainingMinutes / 60);

  const formatTimeRemaining = () => {
    if (timeRemainingHours > 0) {
      return `${timeRemainingHours}h ${timeRemainingMinutes % 60}m`;
    } else if (timeRemainingMinutes > 0) {
      return `${timeRemainingMinutes}m ${timeRemainingSeconds % 60}s`;
    } else {
      return `${timeRemainingSeconds}s`;
    }
  };

  // Get planet names
  const fromPlanet = uiManager.getPlanetWithId(voyage.fromPlanet);
  const toPlanet = uiManager.getPlanetWithId(voyage.toPlanet);

  const fromPlanetName = fromPlanet
    ? getPlanetName(fromPlanet)
    : `…${voyage.fromPlanet.slice(-8)}`;
  const toPlanetName = toPlanet
    ? getPlanetName(toPlanet)
    : `…${voyage.toPlanet.slice(-8)}`;

  // Get biome colors for planet names
  const fromPlanetBiomeColor = isLocatable(fromPlanet)
    ? BiomeTextColors[fromPlanet.biome]
    : undefined;
  const toPlanetBiomeColor = isLocatable(toPlanet)
    ? BiomeTextColors[toPlanet.biome]
    : undefined;

  const account = uiManager.getAccount()?.toLowerCase();
  const isMyVoyage = voyage.player.toLowerCase() === account;
  const stillOwnsSource = fromPlanet?.owner.toLowerCase() === account;
  const inFirstHalf = revertStillInFirstHalf(
    voyage.departureTick,
    voyage.arrivalTick,
    uiManager.getCurrentTick(),
  );
  const canRevert = isMyVoyage && stillOwnsSource && inFirstHalf;
  let revertNote = t("折返保留神器，能量、银和材料各保留一半。");
  if (!stillOwnsSource) {
    revertNote = t("出发星球已经不是你的，不能取消。");
  } else if (!inFirstHalf) {
    revertNote = t("已经飞过一半，不能取消。");
  }

  const copyRevert = () => {
    if (!canRevert) return;
    const text = formatRevertMoveOrder({
      moveId: voyage.eventId,
      toPlanetId: voyage.toPlanet,
      entryFeeWei: uiManager.getGameManager().getTransactionFee(),
    });
    if (submitBrowserOrder(uiManager, text, `revert:${voyage.eventId}`)) return;
    void copyText(text).then((copied) => {
      UIEmitter.getInstance().emit(UIEmitterEvent.MoveOrderCopied, {
        text,
        copied,
        label: t("已复制取消航行单，直接粘贴给 agent"),
      });
    });
  };

  const materials =
    voyage.materialsMoved?.filter(
      (m) => m.materialId !== 0 && m.materialAmount > 0,
    ) ?? [];
  const artifact = voyage.artifactId
    ? uiManager.getArtifactWithId(voyage.artifactId)
    : undefined;
  // Drag and drop handlers
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (!fixedPosition) return;

      e.preventDefault();
      setIsDragging(true);

      const rect = containerRef.current?.getBoundingClientRect();
      if (rect) {
        setDragOffset({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        });
      }
    },
    [fixedPosition],
  );

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging || !fixedPosition) return;

      e.preventDefault();
      setPosition({
        x: e.clientX - dragOffset.x,
        y: e.clientY - dragOffset.y,
      });
    },
    [isDragging, dragOffset, fixedPosition],
  );

  const handleMouseUp = useCallback(() => {
    if (!fixedPosition) return;
    setIsDragging(false);
    // Notify parent of position change
    if (onPositionChange) {
      onPositionChange(position);
    }
  }, [fixedPosition, onPositionChange, position]);

  // Add global mouse event listeners
  React.useEffect(() => {
    if (isDragging) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);

      return () => {
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);
      };
    }
  }, [isDragging, handleMouseMove, handleMouseUp]);

  return (
    <div
      ref={containerRef}
      style={
        fixedPosition
          ? {
              position: "fixed",
              left: `clamp(12px, ${position.x}px, 100vw - 364px)`,
              top: `clamp(12px, ${position.y}px, 100dvh - 430px)`,
              maxHeight: `calc(100dvh - 12px - clamp(12px, ${position.y}px, 100dvh - 430px))`,
              pointerEvents: isHovered ? "none" : "auto",
              zIndex: 1000,
            }
          : {}
      }
    >
      <VoyageCardContainer $hover={isHovered} aria-label={t("航行详情")}>
        <Header
          style={{
            cursor: fixedPosition
              ? isDragging
                ? "grabbing"
                : "grab"
              : "default",
          }}
          onMouseDown={handleMouseDown}
        >
          <strong>
            {voyage.isMultiple
              ? t("{0} 支舰队", voyage.count ?? 0)
              : isMyVoyage
                ? t("我的舰队")
                : t("航行详情")}
          </strong>
          {!voyage.isMultiple && (
            <small title={voyage.eventId}>#{voyage.eventId}</small>
          )}
          {showCloseButton && onClose && (
            <button
              type="button"
              aria-label={t("关闭")}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={onClose}
            >
              ×
            </button>
          )}
        </Header>
        {voyage.isMultiple ? (
          <Row>{t("点击选择舰队")}</Row>
        ) : (
          <>
            <Content>
              {cannon && (
                <Row>
                  <b style={{ color: "#ffdb77" }}>⚡ {t("加农炮航行")}</b>
                  <span>{t("射程 ×2 · 速度 ×{0}", cannon * 5)}</span>
                </Row>
              )}
              <Route>
                <span>{t("出发星球")}</span>
                <b
                  title={voyage.fromPlanet}
                  style={{ color: fromPlanetBiomeColor ?? "#edf0ff" }}
                >
                  {fromPlanetName}
                </b>
                <span>{t("目标星球")}</span>
                <b
                  title={voyage.toPlanet}
                  style={{ color: toPlanetBiomeColor ?? "#edf0ff" }}
                >
                  {toPlanetName}
                </b>
              </Route>
              <PlanetSection>
                <Row>
                  <PlanetSectionTitle>{t("航行进度")}</PlanetSectionTitle>
                  <b>{progress.toFixed(1)}%</b>
                </Row>
                <Meter
                  role="progressbar"
                  aria-label={t("航行进度")}
                  aria-valuenow={Math.round(progress)}
                >
                  <span style={{ width: progress + "%" }} />
                </Meter>
                <Row>
                  <span>{t("剩余时间")}</span>
                  <b style={{ color: "#80ffe1" }}>{formatTimeRemaining()}</b>
                </Row>
                <Row>
                  <span>
                    {t("出发")} {new Date(departureTime).toLocaleTimeString()}
                  </span>
                  <span>
                    {t("抵达")} {new Date(arrivalTime).toLocaleTimeString()}
                  </span>
                </Row>
              </PlanetSection>
              <PlanetSection>
                <PlanetSectionTitle>{t("舰队载荷")}</PlanetSectionTitle>
                <Resources>
                  <Resource>
                    <TooltipTrigger name={TooltipName.Energy}>
                      <Icon type={IconType.Energy} />
                    </TooltipTrigger>
                    {t("能量")}
                    <b>{formatNumber(voyage.energyArriving)}</b>
                  </Resource>
                  <Resource>
                    <TooltipTrigger name={TooltipName.Silver}>
                      <Icon type={IconType.Silver} />
                    </TooltipTrigger>
                    {t("银")}
                    <b>{formatNumber(voyage.silverMoved)}</b>
                  </Resource>
                  {materials.map((mat) => {
                    const id = Number(mat.materialId) as MaterialType;
                    const amount = Number(mat.materialAmount);
                    return (
                      <Resource key={id}>
                        <TooltipTrigger name={getMaterialTooltipName(id)}>
                          <span style={{ color: getMaterialColor(id) }}>
                            {getMaterialIcon(id, 22)}
                          </span>
                        </TooltipTrigger>
                        <span className="material" title={materialNames[id]}>
                          {materialNames[id]}
                        </span>
                        <b>
                          {formatNumber(
                            amount >= 1e18 ? amount / 1e18 : amount,
                          )}
                        </b>
                      </Resource>
                    );
                  })}
                </Resources>
                {voyage.artifactId && (
                  <Row
                    onMouseEnter={() =>
                      uiManager.setHoveringOverArtifact(artifact?.id)
                    }
                    onMouseLeave={() =>
                      uiManager.setHoveringOverArtifact(undefined)
                    }
                  >
                    <span>{t("神器")}</span>
                    {artifact ? (
                      <>
                        <ArtifactImage artifact={artifact} size={24} />
                        <b>
                          {ownedArtifactName(
                            artifact.artifactIndex,
                            artifact.artifactType,
                          )}
                        </b>
                      </>
                    ) : (
                      <b>#{voyage.artifactId.slice(-8)}</b>
                    )}
                  </Row>
                )}
              </PlanetSection>
              <Row>
                <span>{t("玩家")}</span>
                <b title={voyage.player}>
                  {voyage.player.slice(0, 8)}…{voyage.player.slice(-6)}
                </b>
              </Row>
            </Content>
            {isMyVoyage && (
              <Recall>
                <RevertButton
                  type="button"
                  onClick={copyRevert}
                  disabled={!!pending || !canRevert}
                  aria-busy={pending === `revert:${voyage.eventId}`}
                  title={revertNote}
                >
                  {pending === `revert:${voyage.eventId}` ? (
                    <OrderSpinner />
                  ) : direct ? (
                    t("取消航行")
                  ) : (
                    t("复制取消航行")
                  )}
                </RevertButton>
                <small>{revertNote}</small>
              </Recall>
            )}
          </>
        )}
      </VoyageCardContainer>
    </div>
  );
}
