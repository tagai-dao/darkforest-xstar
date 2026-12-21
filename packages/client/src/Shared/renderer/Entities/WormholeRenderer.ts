import type { ArtifactId, WorldCoords } from "@df/types";

import { openingProgress, drawOpening } from "./WormholeOpening";
import { EngineUtils } from "../EngineUtils";
import { WORMHOLE_PROGRAM } from "../Programs/WormholeProgram";
import type { GameGLManager } from "../WebGL/GameGLManager";
import { GenericRenderer } from "../WebGL/GenericRenderer";

export class WormholeRenderer extends GenericRenderer<
  typeof WORMHOLE_PROGRAM,
  GameGLManager
> {
  constructor(manager: GameGLManager) {
    super(manager, WORMHOLE_PROGRAM);
  }

  public queue(
    from: WorldCoords,
    to: WorldCoords,
    id: ArtifactId,
    confirmed: boolean,
    focused: boolean,
    fromRadius: number,
    toRadius: number,
    openingSeconds?: number,
  ) {
    const view = this.manager.renderer.getViewport();
    const a = view.worldToCanvasCoords(from);
    const b = view.worldToCanvasCoords(to);
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length < 2 || !Number.isFinite(length)) return;

    // Match the maximum displacement of the arc, plus its outermost
    // thread and soft fringe. Keep links crossing the screen with both ends outside.
    const fringe = Math.min(15, length * 0.032) + 12;
    const bound = Math.min(64, length * 0.096) + fringe;
    if (
      Math.max(a.x, b.x) < -bound ||
      Math.min(a.x, b.x) > view.viewportWidth + bound ||
      Math.max(a.y, b.y) < -bound ||
      Math.min(a.y, b.y) > view.viewportHeight + bound
    )
      return;
    const nx = -dy / length,
      ny = dx / length;
    const { vertex, link, anchors } = this.attribManagers;
    const labels = [
      a.x,
      b.x,
      view.worldToCanvasDist(fromRadius),
      view.worldToCanvasDist(toRadius),
    ];
    const phase = ((Number.parseInt(id.slice(-4), 16) || 0) * 0.61803399) % 1;
    const progress =
      openingSeconds === undefined ? 1 : openingProgress(openingSeconds);
    if (confirmed && openingSeconds !== undefined) {
      drawOpening(
        this.manager.renderer.overlay2dRenderer.ctx,
        a,
        b,
        labels[2],
        labels[3],
        openingSeconds,
      );
    }
    const props = [length, phase, focused ? 1 : 0, confirmed ? progress : -1];
    const corner = (x: number, y: number, along: number, across: number) => {
      vertex.setVertex(
        [x + nx * across, y + ny * across, along, across],
        this.verts,
      );
      anchors.setVertex(labels, this.verts);
      link.setVertex(props, this.verts++);
    };
    corner(a.x, a.y, 0, -bound);
    corner(a.x, a.y, 0, fringe);
    corner(b.x, b.y, length, -bound);
    corner(b.x, b.y, length, -bound);
    corner(a.x, a.y, 0, fringe);
    corner(b.x, b.y, length, fringe);
  }

  public setUniforms() {
    this.uniformSetters.matrix(this.manager.projectionMatrix);
    this.uniformSetters.time(EngineUtils.getNow());
  }
}
