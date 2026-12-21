import { BatchWithdrawal } from "../Components/BatchWithdrawal";
import { formatNumber, getMaterialScoreMultiplier } from "@df/gamelogic";
import type { LocationId, MaterialType } from "@df/types";

import { MaterialSprite } from "@frontend/Components/MaterialSprite";

import { getMaterialTooltipName } from "@frontend/Panes/Tooltip";

import styled from "styled-components";

import { CenterBackgroundSubtext } from "../Components/CoreUI";
import dfstyles from "../Styles/dfstyles";
import { usePlanet, useUIManager } from "../Utils/AppHooks";
import { useEmitterValue } from "../Utils/EmitterHooks";
import { getMaterialColor } from "../Utils/materialColor";

import type { ModalHandle } from "../Views/ModalPane";

import { TooltipTrigger } from "./Tooltip";

const PlanetMaterialsWrapper = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  max-height: 500px;

  & .row {
    display: flex;
    flex-direction: row;
    justify-content: space-between;
    & > span {
      &:first-child {
        color: ${dfstyles.colors.subtext};
        padding-right: 1em;
      }
    }
  }
  & .message {
    margin: 1em 0;

    & p {
      margin: 0.5em 0;

      &:last-child {
        margin-bottom: 1em;
      }
    }
  }
`;

const MaterialsContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 8px;
  overflow-y: auto;
  max-height: calc(100% - 40px);
  padding-right: 4px;

  /* Force scrollbar to left side */
  direction: rtl;

  & > * {
    direction: ltr; /* Restore normal direction for children */
  }

  /* Custom scrollbar styling - left side scrollbar */
  &::-webkit-scrollbar {
    width: 12px; /* Make scrollbar wider */
    background-color: transparent;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
    border-radius: 6px;
    margin: 4px 0;
  }

  &::-webkit-scrollbar-thumb {
    background: ${dfstyles.colors.borderDarker};
    border-radius: 6px;
    border: 2px solid transparent;
  }

  &::-webkit-scrollbar-thumb:hover {
    background: ${dfstyles.colors.subtext};
  }

  /* Firefox scrollbar */
  scrollbar-width: thin;
  scrollbar-color: ${dfstyles.colors.borderDarker} transparent;
`;

const MaterialCard = styled.div`
  display: flex;
  flex-direction: column;
  padding: 6px;
  background-color: ${dfstyles.colors.backgroundlighter};
  border: 1px solid ${dfstyles.colors.borderDarker};
  border-radius: 6px;
  gap: 2px;
  min-height: fit-content;
`;

const MaterialHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const MaterialIcon = styled.div<{ color: string }>`
  width: 16px;
  height: 16px;
  background-color: transparent;
  border-radius: 3px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  line-height: 1;
  cursor: help;
`;

const MaterialName = styled.div<{ color: string }>`
  color: ${(props) => props.color};
  font-weight: bold;
  font-size: 16px;
`;

const MaterialStats = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  color: ${dfstyles.colors.subtext};
`;

const MaterialBar = styled.div<{
  percentage: number;
  materialID: MaterialType;
}>`
  width: 100%;
  height: 10px;
  background-color: ${dfstyles.colors.borderDarker};
  border-radius: 4px;
  overflow: hidden;
  position: relative;

  &::after {
    content: "";
    display: block;
    width: ${(props) => props.percentage}%;
    height: 100%;
    background-color: ${(props) => getMaterialColor(props.materialID)};
    transition: width 0.3s ease;
  }
`;

const MaterialBarText = styled.div`
  position: absolute;
  top: 40%;
  left: 50%;
  transform: translate(-50%, -50%);
  font-size: 10px;
  font-weight: bold;
  color: white;
  text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.8);
  z-index: 1;
  pointer-events: none;
`;

const MaterialScoreInfo = styled.div`
  font-size: 15px;
  color: ${dfstyles.colors.subtext};
  padding: 4px 6px;
  border-radius: 3px;
  border: 1px solid ${dfstyles.colors.borderDarker};
  margin-top: 4px;
`;

export function getMaterialName(materialId: MaterialType): string {
  switch (materialId) {
    case 1:
      return "WATER CRYSTALS";
    case 2:
      return "LIVING WOOD";
    case 3:
      return "WINDSTEEL";
    case 4:
      return "AURORIUM";
    case 5:
      return "MYCELIUM GEL";
    case 6:
      return "SANDGLASS";
    case 7:
      return "CRYOSTONE";
    case 8:
      return "SCRAPIUM";
    case 9:
      return "PYROSTEEL";
    case 10:
      return "BLACKALLOY";
    case 11:
      return "CRYSTAL";
    default:
      return "Unknown";
  }
}

export function getMaterialIcon(
  materialId: MaterialType,
  size: number = 64, // Doubled from 64 to 128 (twice as big: 64 * 2 = 128)
): React.ReactElement {
  return <MaterialSprite materialId={materialId} size={size} />;
}

export { getMaterialColor } from "../Utils/materialColor";
export { getMaterialScoreMultiplier } from "@df/gamelogic";

export function getMaterialDescription(id: number): string {
  switch (id) {
    case 1:
      return "A shimmering liquid harvested from deep ocean wells, used in cooling systems, fluidic shields, and hydro-reactive engines.";
    case 2:
      return "An organic, flexible biofiber that forms the core of regenerative hull plating and photosynthetic tech modules.";
    case 3:
      return "Lightweight and highly conductive alloy spun from atmospheric windsteel veins; vital for turbine propulsion and trade ship frames.";
    case 4:
      return "Luminous mineral infused with polar energy, mined from aurora-lit tundra fields. Used in advanced navigation cores, sensor arrays, and energy-reflective ship plating.";
    case 5:
      return "Pulsating fungal gel infused with life essence; powers alchemical reactors and mycelial growth algorithms.";
    case 6:
      return "Sharp, granular shards capable of storing temporal energy—used in chrono-sensors and time-slowing projectiles.";
    case 7:
      return "Frozen mineral forged in vacuum conditions, used in advanced refrigeration, stasis chambers, and cryo-lasers.";
    case 8:
      return "Junk-forged alloy made from Wasteland scraps, restructured into modular components for rough industrial builds.";
    case 9:
      return "Ultra-dense alloy mined from volcanic zones, ideal for magma engines, high-heat armor, and thermal weapon cores.";
    case 10:
      return "A forbidden dark alloy synthesized from corrupted zones. Dense, unstable, and extremely powerful in shadow-tech applications.";
    case 11:
      return "Crystallized corruption extracted from reality-warped biomes. Essential for ZK-reactors, entropy drives, and unstable modules.";
    default:
      return "Unknown material of mysterious origin.";
  }
}

export function PlanetMaterialsPane({
  initialPlanetId,
  modal: _modal,
}: {
  initialPlanetId: LocationId | undefined;
  modal: ModalHandle;
}) {
  const uiManager = useUIManager();
  const planetId = useEmitterValue(
    uiManager.selectedPlanetId$,
    initialPlanetId,
  );
  const planet = usePlanet(uiManager, planetId).value;
  if (!planet) {
    return (
      <CenterBackgroundSubtext width="100%" height="200px">
        No planet selected
      </CenterBackgroundSubtext>
    );
  }

  const activeMaterials =
    planet.materials?.filter(
      (mat) => mat.materialId !== 0 && Number(mat.materialAmount) > 0,
    ) || [];

  return (
    <PlanetMaterialsWrapper>
      {planet.planetType === 4 && (
        <BatchWithdrawal key={planet.locationId} planet={planet} />
      )}
      {activeMaterials.length === 0 ? (
        <CenterBackgroundSubtext width="100%" height="100px">
          No materials found on this planet
        </CenterBackgroundSubtext>
      ) : (
        <MaterialsContainer>
          {activeMaterials.map((mat) => {
            const percentage =
              Number(mat.cap) > 0
                ? (Number(mat.materialAmount) / Number(mat.cap)) * 100
                : 0;
            const materialColor = getMaterialColor(mat.materialId);
            const scoreMultiplier = getMaterialScoreMultiplier(mat.materialId);

            return (
              <MaterialCard key={mat.materialId}>
                <MaterialHeader>
                  <TooltipTrigger name={getMaterialTooltipName(mat.materialId)}>
                    <MaterialIcon color={materialColor}>
                      {getMaterialIcon(mat.materialId)}
                    </MaterialIcon>
                  </TooltipTrigger>
                  <MaterialName color={materialColor}>
                    {getMaterialName(mat.materialId)}
                  </MaterialName>
                </MaterialHeader>

                <MaterialStats>
                  {mat.growth && (
                    <div style={{ color: materialColor }}>
                      Growth Rate: {formatNumber(Number(mat.growthRate), 2)}
                    </div>
                  )}
                </MaterialStats>

                {/* Score multiplier info */}
                <MaterialScoreInfo>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      color: "white",
                    }}
                  >
                    <span>Withdraw Score Multiplier: {scoreMultiplier}</span>
                  </div>
                </MaterialScoreInfo>

                {/* Material quantity vs cap progress bar - shows current status only */}
                <MaterialBar
                  percentage={percentage}
                  materialID={mat.materialId}
                >
                  <MaterialBarText>
                    {formatNumber(mat.materialAmount)} / {formatNumber(mat.cap)}
                  </MaterialBarText>
                </MaterialBar>
              </MaterialCard>
            );
          })}
        </MaterialsContainer>
      )}
    </PlanetMaterialsWrapper>
  );
}
