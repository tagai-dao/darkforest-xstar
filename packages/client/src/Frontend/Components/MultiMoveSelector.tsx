import { useEffect, useRef } from "react";
import styled from "styled-components";
import type { QueuedArrival } from "@df/types";
import { isLocatable, formatNumber } from "@df/gamelogic";
import { useUIManager } from "../Utils/AppHooks";
import { mapPanel } from "../Styles/mapPanel";
import { t } from "@frontend/i18n/locale";
import { Icon, IconType } from "../Components/Icons";
import { getPlanetName } from "@df/procedural";
import { BiomeTextColors } from "../Styles/Colors";

const Container = styled.div`
  position: absolute;
  ${mapPanel}
  z-index: 1000;
  padding: 12px;
  width: min(286px, calc(100vw - 24px));
  box-sizing: border-box;
  max-height: min(420px, calc(100dvh - 24px));
  overflow: auto;
  scrollbar-color: #366075 transparent;
  scrollbar-width: thin;
`;

const Header = styled.div`
  color: #edf0ff;
  font-size: 15px;
  font-weight: 700;
  margin-bottom: 10px;
  padding-bottom: 8px;
  border-bottom: 1px solid #374364;
`;

const MoveList = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  margin-bottom: 4px;
`;

const MoveItem = styled.button<{ $selected: boolean }>`
  background: ${(p) => (p.$selected ? "#194451" : "#102e3b")};
  color: #dceafa;
  border: 1px solid ${(p) => (p.$selected ? "#78f8df" : "#29505d")};
  padding: 5px 2px;
  border-radius: 6px;
  cursor: pointer;
  &:hover {
    border-color: #78f8df;
  }
`;

const MoveInfo = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  align-items: center;
  justify-content: center;
`;

const MoveDetails = styled.div`
  color: #d0e2f7;
  font-size: 11px;
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const MoveDetailRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 4px;
  font-size: 10px;
`;

const DirectionGroup = styled.div`
  margin-bottom: 8px;
  padding: 8px;
  background: #0c232f;
  border: 1px solid #317675;
  border-radius: 8px;
`;

const DirectionHeader = styled.div`
  color: #78f8df;
  font-size: 11px;
  font-weight: bold;
  margin-bottom: 4px;
  overflow-wrap: anywhere;
  letter-spacing: 0.5px;
  display: flex;
  gap: 8px;
  align-items: center;
`;

const PlanetName = styled.span<{ biomeColor?: string }>`
  color: ${(props) => props.biomeColor || "#4a9eff"};
  cursor: pointer;
  transition: color 0.2s ease;

  &:hover {
    color: ${(props) => props.biomeColor || "#66b3ff"};
    text-decoration: underline;
  }
`;

const Arrow = styled.span`
  color: #78f8df;
  user-select: none;
`;

interface MultiMoveSelectorProps {
  moves: QueuedArrival[];
  selectedMoveId?: string;
  onSelectMove: (move: QueuedArrival) => void;
  onClose: () => void;
  position: { x: number; y: number };
}

export function MultiMoveSelector({
  moves,
  selectedMoveId,
  onSelectMove,
  onClose,
  position,
}: MultiMoveSelectorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const uiManager = useUIManager();

  // Handle clicking outside to close the selector
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        onClose();
      }
    };

    // Add a longer delay to prevent immediate closing and allow stable interaction
    const timeoutId = setTimeout(() => {
      document.addEventListener("mousedown", handleClickOutside);
    }, 500);

    return () => {
      clearTimeout(timeoutId);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [onClose]);

  // Group moves by direction (from -> to)
  const groupedMoves = moves.reduce(
    (groups, move) => {
      const key = `${move.fromPlanet}-${move.toPlanet}`;
      if (!groups[key]) {
        groups[key] = [];
      }
      groups[key].push(move);
      return groups;
    },
    {} as Record<string, QueuedArrival[]>,
  );

  const handleMoveClick = (move: QueuedArrival) => {
    onSelectMove(move);
    // Don't close the selector automatically - let user see the details
    // The selector will stay open until they click outside or select another move
  };

  const formatMoveTime = (move: QueuedArrival) => {
    // Use the same logic as SelectedVoyagePane
    const currentTime = Date.now();
    const arrivalTime = uiManager.convertTickToMs(move.arrivalTick);
    const timeLeft = arrivalTime - currentTime;

    if (timeLeft <= 0) return t("已抵达");

    const minutes = Math.floor(timeLeft / 60000);
    const seconds = Math.floor((timeLeft % 60000) / 1000);
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  };

  const formatProgress = (move: QueuedArrival) => {
    // Use the same logic as SelectedVoyagePane
    const currentTime = Date.now();
    const departureTime = uiManager.convertTickToMs(move.departureTick);
    const arrivalTime = uiManager.convertTickToMs(move.arrivalTick);
    const totalJourneyTime = arrivalTime - departureTime;
    const elapsedTime = currentTime - departureTime;
    const progress = Math.max(
      0,
      Math.min(100, (elapsedTime / totalJourneyTime) * 100),
    );

    return `${progress.toFixed(1)}%`;
  };

  return (
    <Container
      ref={containerRef}
      style={{
        left: `clamp(12px, ${position.x}px, 100vw - 298px)`,
        top: `clamp(12px, ${position.y}px, 100dvh - 432px)`,
      }}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <Header>
        {t("选择舰队")} · {moves.length}
      </Header>

      {Object.entries(groupedMoves).map(([direction, directionMoves]) => {
        const fromPlanet = uiManager.getPlanetWithId(
          directionMoves[0].fromPlanet,
        );
        const toPlanet = uiManager.getPlanetWithId(directionMoves[0].toPlanet);

        const fromPlanetName =
          getPlanetName(fromPlanet) ||
          `${directionMoves[0].fromPlanet.slice(0, 8)}...`;
        const toPlanetName =
          getPlanetName(toPlanet) ||
          `${directionMoves[0].toPlanet.slice(0, 8)}...`;

        // Get biome colors for planet names
        const fromPlanetBiomeColor = isLocatable(fromPlanet)
          ? BiomeTextColors[fromPlanet.biome]
          : undefined;
        const toPlanetBiomeColor = isLocatable(toPlanet)
          ? BiomeTextColors[toPlanet.biome]
          : undefined;

        return (
          <DirectionGroup key={direction}>
            <DirectionHeader>
              <PlanetName
                biomeColor={fromPlanetBiomeColor}
                onClick={(e) => {
                  e.stopPropagation();
                  if (isLocatable(fromPlanet))
                    uiManager.setSelectedPlanet(fromPlanet);
                }}
                onMouseEnter={() => {
                  if (isLocatable(fromPlanet))
                    uiManager.setHoveringOverPlanet(fromPlanet, false);
                }}
                onMouseLeave={() => {
                  uiManager.setHoveringOverPlanet(undefined, false);
                }}
                title={fromPlanetName}
              >
                {fromPlanetName}
              </PlanetName>
              <Arrow>→</Arrow>
              <PlanetName
                biomeColor={toPlanetBiomeColor}
                onClick={(e) => {
                  e.stopPropagation();
                  if (isLocatable(toPlanet))
                    uiManager.setSelectedPlanet(toPlanet);
                }}
                onMouseEnter={() => {
                  if (isLocatable(toPlanet))
                    uiManager.setHoveringOverPlanet(toPlanet, false);
                }}
                onMouseLeave={() => {
                  uiManager.setHoveringOverPlanet(undefined, false);
                }}
                title={toPlanetName}
              >
                {toPlanetName}
              </PlanetName>
            </DirectionHeader>
            <MoveList>
              {directionMoves.map((move) => (
                <MoveItem
                  key={move.eventId}
                  $selected={selectedMoveId === move.eventId}
                  type="button"
                  aria-pressed={selectedMoveId === move.eventId}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleMoveClick(move);
                  }}
                >
                  <MoveInfo>
                    <MoveDetails>
                      {uiManager.localVoyages?.cannons.rarity(move) && (
                        <span style={{ color: "#ffdb77" }}>⚡ {t("加农炮")}</span>
                      )}
                      <MoveDetailRow>
                        <span>{formatMoveTime(move)}</span>{" "}
                        <span>{formatProgress(move)}</span>
                      </MoveDetailRow>
                      <MoveDetailRow>
                        <span>
                          <Icon type={IconType.Energy} />{" "}
                          {formatNumber(move.energyArriving)}
                        </span>
                      </MoveDetailRow>
                    </MoveDetails>
                  </MoveInfo>
                </MoveItem>
              ))}
            </MoveList>
          </DirectionGroup>
        );
      })}
    </Container>
  );
}
