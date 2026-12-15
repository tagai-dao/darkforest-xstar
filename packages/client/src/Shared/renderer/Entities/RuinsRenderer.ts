import { getPlanetCosmetic } from "@df/procedural";
import type {
  CanvasCoords,
  Planet,
  RGBVec,
  RuinsRendererType,
  WorldCoords,
} from "@df/types";
import { RendererType } from "@df/types";

import { EngineUtils } from "../EngineUtils";
import { RUINS_PROGRAM_DEFINITION } from "../Programs/RuinsProgram";
import { stellarBiome } from "../Programs/StellarSkin";
import type { GameGLManager } from "../WebGL/GameGLManager";
import { GenericRenderer } from "../WebGL/GenericRenderer";

export class RuinsRenderer
  extends GenericRenderer<typeof RUINS_PROGRAM_DEFINITION, GameGLManager>
  implements RuinsRendererType
{
  quad3Buffer: number[];
  quad2Buffer: number[];

  rendererType = RendererType.Ruins;

  constructor(manager: GameGLManager) {
    super(manager, RUINS_PROGRAM_DEFINITION);

    this.quad3Buffer = EngineUtils.makeEmptyQuad();
    this.quad2Buffer = EngineUtils.makeQuadVec2(-1, 1, 1, -1);
  }

  public queueRuinsScreen(
    planet: Planet,
    center: CanvasCoords,
    radius: number,
    z: number,
  ) {
    const cosmetic = getPlanetCosmetic(planet);

    if (!cosmetic.ruins) return;
    const bloom = cosmetic.ruins[planet.planetLevel];
    this.queueBloom(center, radius, z, cosmetic.baseColor, bloom.weights, [
      6 + planet.planetLevel,
      bloom.props[1],
      bloom.props[2],
      stellarBiome(planet),
    ]);
  }

  private queueBloom(
    center: CanvasCoords,
    radius: number,
    z: number,
    color: RGBVec,
    weights: [number, number, number, number],
    props: [number, number, number, number],
  ) {
    const {
      position,
      color: colorA,
      rectPos,
      weights: weightsA,
      props: propsA,
    } = this.attribManagers;

    const r = radius * 1.0;

    const x1 = center.x - r;
    const y1 = center.y - r;
    const x2 = center.x + r;
    const y2 = center.y + r;

    EngineUtils.makeQuadBuffered(this.quad3Buffer, x1, y1, x2, y2, z);
    position.setVertex(this.quad3Buffer, this.verts);
    rectPos.setVertex(this.quad2Buffer, this.verts);

    // push the same color 6 times
    for (let i = 0; i < 6; i++) {
      colorA.setVertex(color, this.verts + i);
      weightsA.setVertex(weights, this.verts + i);
      propsA.setVertex(props, this.verts + i);
    }

    this.verts += 6;
  }

  public queueRuins(
    planet: Planet,
    centerW: WorldCoords,
    radiusW: number,
  ): void {
    const center = this.manager.renderer
      .getViewport()
      .worldToCanvasCoords(centerW);
    const radius = this.manager.renderer
      .getViewport()
      .worldToCanvasDist(radiusW);
    const z = EngineUtils.getPlanetZIndex(planet);

    this.queueRuinsScreen(planet, center, radius, z);
  }

  public setUniforms() {
    this.uniformSetters.matrix(this.manager.projectionMatrix);

    const time = EngineUtils.getNow();
    this.uniformSetters.time(time);
  }
}
