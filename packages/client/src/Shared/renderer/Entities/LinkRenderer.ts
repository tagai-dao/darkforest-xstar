import { isActivated } from "@df/gamelogic";
import type {
  Artifact,
  ArtifactId,
  LinkRendererType,
  LocationId,
} from "@df/types";
import { ArtifactType, RendererType, RenderZIndex, Setting } from "@df/types";

import { engineConsts } from "../EngineConsts";
import type { Renderer } from "../Renderer";
import type { GameGLManager } from "../WebGL/GameGLManager";
import { WormholeOpenings, OPEN_SECONDS } from "./WormholeOpening";
import { WormholeRenderer } from "./WormholeRenderer";

const { purpleA, blueA, pinkA, sensaichaA } = engineConsts.colors;

export class LinkRenderer implements LinkRendererType {
  renderer: Renderer;

  rendererType = RendererType.Link;

  private readonly wormholes: WormholeRenderer;

  constructor(gl: GameGLManager) {
    this.wormholes = new WormholeRenderer(gl);
    this.renderer = gl.renderer;
  }

  private openings?: WormholeOpenings;
  private previewStart?: number;

  previewWormhole() {
    this.previewStart = Date.now();
    return () => {
      this.previewStart = undefined;
    };
  }

  private queuePreview(seconds: number) {
    const view = this.renderer.getViewport();
    const w = view.viewportWidth,
      h = view.viewportHeight;
    const half = Math.min(260, w * 0.31);
    const radius = Math.min(31, w * 0.052);
    const a = { x: w / 2 - half, y: h / 2 + half * 0.17 };
    const b = { x: w / 2 + half, y: h / 2 - half * 0.17 };
    const ctx = this.renderer.overlay2dRenderer.ctx;
    ctx.save();
    for (const p of [a, b]) {
      const g = ctx.createRadialGradient(
        p.x - radius * 0.4,
        p.y - radius * 0.45,
        0,
        p.x,
        p.y,
        radius,
      );
      g.addColorStop(0, "#abdbff");
      g.addColorStop(0.54, "#5a59bb");
      g.addColorStop(0.93, "#120e3b");
      g.addColorStop(1, "#bd9bff");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.restore();
    this.wormholes.queue(
      view.canvasToWorldCoords(a),
      view.canvasToWorldCoords(b),
      "0005" as ArtifactId,
      true,
      true,
      radius * view.scale,
      radius * view.scale,
      seconds,
    );
  }

  queueLinks() {
    const { context: gameUIManager } = this.renderer;

    const openings = (this.openings ??= new WormholeOpenings());
    openings.begin();
    const confirmed = Array.from(gameUIManager.getLinks());
    for (const { intent } of gameUIManager.getUnconfirmedLinkActivations()) {
      if (
        intent.linkTo &&
        !confirmed.some((l) => l.artifactId === intent.artifactId)
      ) {
        this.drawVoyagePath(
          intent.locationId,
          intent.linkTo,
          intent.artifactId,
          false,
        );
      }
    }
    for (const link of confirmed) {
      const artifact = gameUIManager.getArtifactWithId(link.artifactId);
      if (!artifact) continue;
      const seconds =
        artifact.artifactType === ArtifactType.Wormhole
          ? openings.observe(
              link,
              artifact.activateTick,
              this.renderer.now,
              () =>
                !document.hidden &&
                !window.matchMedia("(prefers-reduced-motion: reduce)")
                  .matches &&
                !gameUIManager
                  .getStringSetting(Setting.DisabledAnimations)
                  ?.split(",")
                  .includes("wormhole"),
            )
          : undefined;
      this.drawVoyagePath(
        link.from,
        link.to,
        link.artifactId,
        true,
        seconds,
        artifact,
      );
    }
    openings.end();
    if (this.previewStart !== undefined) {
      const elapsed = Math.max(
        0,
        (this.renderer.now - this.previewStart) / 1000,
      );
      if (elapsed < OPEN_SECONDS) this.queuePreview(elapsed);
      else this.previewStart = undefined;
    }
  }

  private drawVoyagePath(
    from: LocationId,
    to: LocationId,
    artifactId: ArtifactId,
    confirmed: boolean,
    seconds?: number,
    artifact: Artifact | undefined = this.renderer.context.getArtifactWithId(
      artifactId,
    ),
  ) {
    const { context: gameUIManager } = this.renderer;

    const fromLoc = gameUIManager.getLocationOfPlanet(from);
    const fromPlanet = gameUIManager.getPlanetWithId(from);
    const toLoc = gameUIManager.getLocationOfPlanet(to);
    const toPlanet = gameUIManager.getPlanetWithId(to);

    if (!fromPlanet || !fromLoc || !toLoc || !toPlanet) {
      return;
    }

    if (!artifact) {
      return;
    }

    if (artifact.artifactType === ArtifactType.Wormhole) {
      this.wormholes.queue(
        fromLoc.coords,
        toLoc.coords,
        artifactId,
        confirmed,
        artifactId === gameUIManager.getHoveringOverArtifactId() &&
          isActivated(artifact),
        gameUIManager.getRadiusOfPlanetLevel(fromPlanet.planetLevel),
        gameUIManager.getRadiusOfPlanetLevel(toPlanet.planetLevel),
        seconds,
      );
      return;
    }

    let lineColor = purpleA;

    if (artifact.artifactType === ArtifactType.IceLink) {
      lineColor = blueA;
    }

    if (artifact.artifactType === ArtifactType.FireLink) {
      lineColor = pinkA;
    }

    if (artifact.artifactType === ArtifactType.BlackDomain) {
      lineColor = sensaichaA;
    }

    this.renderer.lineRenderer.queueLineWorld(
      fromLoc.coords,
      toLoc.coords,
      lineColor,
      confirmed ? 2 : 1,
      RenderZIndex.Voyages,
      !confirmed,
    );
  }

  flush() {
    if (this.wormholes.verts) this.wormholes.flush();
  }
}
