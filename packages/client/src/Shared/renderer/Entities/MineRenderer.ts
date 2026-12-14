import type {
  CanvasCoords,
  MineRendererType,
  Planet,
  WorldCoords,
} from "@df/types";
import { RendererType } from "@df/types";

import { engineConsts } from "../EngineConsts";
import { EngineUtils } from "../EngineUtils";
import type { Renderer } from "../Renderer";
import type { GameGLManager } from "../WebGL/GameGLManager";

export class MineRenderer implements MineRendererType {
  manager: GameGLManager;

  rendererType = RendererType.Mine;

  renderer: Renderer;

  constructor(manager: GameGLManager) {
    this.manager = manager;
    this.renderer = manager.renderer;
  }

  public queueMineScreen(
    planet: Planet,
    center: CanvasCoords,
    radius: number,
    z: number,
  ) {
    const { beltRenderer, mineBodyRenderer } = this.renderer;
    mineBodyRenderer.queueMineScreen(planet, center, radius, z);
    if (radius >= 10) {
      beltRenderer.queueBeltAtIdx(
        planet,
        center,
        radius,
        engineConsts.colors.white,
        0,
        -0.24,
        true,
      );
    }
  }

  public queueMine(planet: Planet, centerW: WorldCoords, radiusW: number) {
    const center = this.manager.renderer
      .getViewport()
      .worldToCanvasCoords(centerW);
    const radius = this.manager.renderer
      .getViewport()
      .worldToCanvasDist(radiusW);
    const z = EngineUtils.getPlanetZIndex(planet);

    this.queueMineScreen(planet, center, radius, z);
  }

  public flush() {
    const { beltRenderer, mineBodyRenderer } = this.manager.renderer;
    beltRenderer.flush();
    mineBodyRenderer.flush();
  }

  public setUniforms() {
    const { beltRenderer, mineBodyRenderer } = this.manager.renderer;
    if (mineBodyRenderer.setUniforms) {
      mineBodyRenderer.setUniforms();
    }
    if (beltRenderer.setUniforms) {
      beltRenderer.setUniforms();
    }
  }
}
