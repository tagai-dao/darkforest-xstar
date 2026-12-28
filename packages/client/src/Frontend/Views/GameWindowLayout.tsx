import type { ActionRecord } from "../../Backend/Save/FileChunkSource";
import { Setting } from "@df/types";
import { AmbiencePane } from "@frontend/Panes/AmbiencePane";
import { useCallback, useEffect, useState } from "react";
import styled from "styled-components";

import { ActionHistory } from "../Components/ActionHistory";
import { StatusBar, WalletStatus } from "../Components/BrowserWallet";
import {
  CanvasContainer,
  CanvasWrapper,
  MainWindow,
  WindowWrapper,
} from "../Components/GameWindowComponents";
import {
  NewPlayerGuide,
  useNewPlayerGuide,
} from "../Components/NewPlayerGuide";
import { PublicGameStatus } from "../Components/PublicGameStatus";
import { SelectedVoyageDisplay } from "../Components/SelectedVoyageDisplay";
import { GameCinematics } from "../Game/Cinematics/GameCinematics";
import ControllableCanvas from "../Game/ControllableCanvas";
import { ArtifactHoverPane } from "../Panes/ArtifactHoverPane";
import { CoordsPane } from "../Panes/CoordsPane";
import { HoverPlanetPane } from "../Panes/HoverPlanetPane";
import { SelectedPlanetSidePane } from "../Panes/SelectedPlanetSidePane";
import { useUIManager } from "../Utils/AppHooks";
import { useGameShortcut } from "../Utils/useGameShortcut";
import { usePlanetShortcuts } from "../Utils/usePlanetShortcuts";
import { useBooleanSetting } from "../Utils/SettingsHooks";
import { NotificationsPane } from "./Notifications";

/**
 * 游戏画面布局。原版 Dark Forest 的侧栏、顶栏和弹窗都不再挂载，
 * 所以旧快捷键不会生效，存档里记着“打开”的旧弹窗也不会自动恢复。
 */
export function GameWindowLayout({
  showPublicStatus = false,
  homeReady = false,
  guideWallet,
  actions = [],
  onReturnHome,
}: {
  showPublicStatus?: boolean;
  homeReady?: boolean;
  guideWallet?: string;
  actions?: ActionRecord[];
  onReturnHome?: () => void;
}) {
  const uiManager = useUIManager();
  const historySetting = useBooleanSetting(
    uiManager,
    Setting.ShowActionHistory,
  );
  const [historyVisible, setHistoryVisible] = historySetting;
  useGameShortcut("actionHistory", () => setHistoryVisible(!historyVisible));

  const [mapInputReady, setMapInputReady] = useState(false);
  const { guideStart, openGuide, closeGuide } = useNewPlayerGuide(
    uiManager,
    mapInputReady ? guideWallet : undefined,
  );
  const [planetsOpen, setPlanetsOpen] = useState(false);
  const planetShortcuts = usePlanetShortcuts(
    mapInputReady && guideStart === undefined,
    () => setPlanetsOpen(false),
  );

  // 浮层统一渲染到这个容器里。
  const [overlayContainer, setOverlayContainer] = useState<
    HTMLDivElement | undefined
  >();
  const overlayRef = useCallback((node: HTMLDivElement | null) => {
    setOverlayContainer(node ?? undefined);
  }, []);
  useEffect(() => {
    uiManager.setOverlayContainer(overlayContainer);
  }, [uiManager, overlayContainer]);

  return (
    <WindowWrapper>
      <GameCinematics
        key={uiManager.getAccount() ?? "guest"}
        historySetting={historySetting}
        ready={mapInputReady}
        blocked={guideStart !== undefined}
      />
      {!showPublicStatus && (
        <StatusBar>
          <WalletStatus />
          <NotificationsPane />
        </StatusBar>
      )}
      {showPublicStatus && (
        <PublicGameStatus
          homeReady={homeReady}
          planetShortcuts={planetShortcuts}
          planetsOpen={planetsOpen}
          setPlanetsOpen={setPlanetsOpen}
          onOpenGuide={openGuide}
        />
      )}
      <MapFooter>
        <ActionHistory actions={actions} visible={historyVisible} />
        <CoordsPane />
      </MapFooter>
      {showPublicStatus && mapInputReady && guideStart !== undefined && (
        <NewPlayerGuide
          key={guideStart}
          uiManager={uiManager}
          walletAddress={guideWallet}
          homeReady={homeReady}
          startAt={guideStart}
          onClose={closeGuide}
        />
      )}

      <div ref={overlayRef} />

      <MainWindow>
        <CanvasContainer>
          <CanvasWrapper>
            <ControllableCanvas
              onInputReadyChange={setMapInputReady}
              onReturnHome={onReturnHome}
            >
              <AmbiencePane />
            </ControllableCanvas>
          </CanvasWrapper>
          <HoverPlanetPane />
          <SelectedPlanetSidePane shortcuts={planetShortcuts} />
          <ArtifactHoverPane />
          <SelectedVoyageDisplay />
        </CanvasContainer>
      </MainWindow>
    </WindowWrapper>
  );
}

const MapFooter = styled.div`
  position: fixed;
  bottom: 12px;
  inset-inline: 16px;
  z-index: 6;
  display: flex;
  align-items: flex-end;
  gap: 12px;
  pointer-events: none;

  /* 宽屏给右侧星球面板留空，记录和坐标都停在它左边。 */
  @media (min-width: 900px) {
    padding-right: 328px;
  }

  > section {
    flex: 0 1 auto;
    min-width: 0;
    max-width: 100%;
  }

  > :last-child {
    flex: none;
  }

  @media (max-width: 899px) {
    flex-direction: column;
    align-items: flex-start;

    > section {
      max-width: 100%;
    }
  }
`;
