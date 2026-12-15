import { getPlanetCosmetic, hslToRgb } from "@df/procedural";
import type {
  CanvasCoords,
  MineBodyRendererType,
  Planet,
  RGBVec,
  WorldCoords,
} from "@df/types";
import { DrawMode, RendererType } from "@df/types";

import { EngineUtils } from "../EngineUtils";
import { MINE_PROGRAM_DEFINITION } from "../Programs/MineProgram";
import { stellarBiome } from "../Programs/StellarSkin";
import type { GameGLManager } from "../WebGL/GameGLManager";
import { GenericRenderer } from "../WebGL/GenericRenderer";

/** Renderers asteroids at the center of silver mines  */
export class MineBodyRenderer
  extends GenericRenderer<typeof MINE_PROGRAM_DEFINITION, GameGLManager>
  implements MineBodyRendererType
{
  rendererType = RendererType.MineBody;
  constructor(manager: GameGLManager) {
    super(manager, MINE_PROGRAM_DEFINITION);
  }

  private queuePoint(
    { x, y }: CanvasCoords,
    z: number,
    radius: number, // canvas coords
    color: RGBVec,
    seed: number,
    offset: number,
    size: number,
    orbit: number,
    biome: number,
  ) {
    const {
      position: posA,
      radius: radiusA,
      color: colorA,
      seed: seedA,
      offset: offsetA,
    } = this.attribManagers;

    posA.setVertex([x, y, z], this.verts);
    radiusA.setVertex([radius], this.verts);
    colorA.setVertex(color, this.verts);
    seedA.setVertex([seed], this.verts);
    offsetA.setVertex([offset, size, orbit, biome], this.verts);

    this.verts += 1;
  }

  queueMineScreen(
    planet: Planet,
    center: WorldCoords,
    radius: number,
    z: number,
  ) {
    const cosmetic = getPlanetCosmetic(planet);
    const { seed } = cosmetic;
    const biome = stellarBiome(planet);
    const rank = planet.planetLevel;
    const numAsteroids = 3 + rank;
    const detail = radius >= 20;
    const interval = (2 * Math.PI) / numAsteroids;
    const [h, s, l] = cosmetic.asteroidHsl;

    if (rank >= 8) {
      this.queuePoint(
        center,
        z,
        radius,
        [255, 185, 81],
        seed % 971,
        0.2,
        0.24 + 0.075 * (rank - 8),
        0.035,
        biome,
      );
    }
    const p = 5;

    for (let i = 0; i < numAsteroids; i++) {
      const offset = i * interval;
      const rand1 = ((seed + 1741 * i) % p) / p; // bad deterinistic random
      const rand2 = ((seed + 1741 * (i + 10)) % p) / p; // bad deterinistic random

      const delS = -20 + rand1 * 40;
      const delL = -12 + rand2 * 24;

      const ptColor = hslToRgb([h + 13, 0.78 * (s + delS), l + delL]);
      const size = (0.44 - 0.014 * rank) * (0.75 + 0.48 * rand1);
      this.queuePoint(
        center,
        z,
        radius,
        ptColor,
        (seed % 997) + i,
        offset,
        size,
        0.68,
        biome,
      );
      if (detail && rank >= 3) {
        this.queuePoint(
          center,
          z,
          radius,
          [185, 202, 222],
          (seed % 991) + i,
          offset + 0.34,
          0.083 + rand2 * 0.083,
          1.03,
          biome,
        );
      }
      if (detail && rank >= 6) {
        this.queuePoint(
          center,
          z,
          radius,
          [255, 181, 62],
          (seed % 983) + i,
          offset - 0.31,
          0.08 + rand1 * 0.049,
          0.395,
          biome,
        );
      }
    }
  }

  queueMine(planet: Planet, centerW: WorldCoords, radiusW: number) {
    const center = this.manager.renderer
      .getViewport()
      .worldToCanvasCoords(centerW);
    const radius = this.manager.renderer
      .getViewport()
      .worldToCanvasDist(radiusW);
    const z = EngineUtils.getPlanetZIndex(planet);

    this.queueMineScreen(planet, center, radius, z);
  }

  public setUniforms() {
    this.uniformSetters.pixelRatio(this.manager.pixelRatio);
    this.uniformSetters.matrix(this.manager.projectionMatrix);
    this.uniformSetters.now(EngineUtils.getNow());
  }

  flush() {
    super.flush(DrawMode.Points);
  }
}
