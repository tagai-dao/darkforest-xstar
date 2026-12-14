import { isActivated } from "@df/gamelogic";
import type { ArtifactId, LinkRendererType, LocationId } from "@df/types";
import { ArtifactType, RendererType, RenderZIndex } from "@df/types";

import { engineConsts } from "../EngineConsts";
import type { Renderer } from "../Renderer";
import type { GameGLManager } from "../WebGL/GameGLManager";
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

  queueLinks() {
    const { context: gameUIManager } = this.renderer;

    for (const unconfirmedLink of gameUIManager.getUnconfirmedLinkActivations()) {
      if (unconfirmedLink.intent.linkTo) {
        this.drawVoyagePath(
          unconfirmedLink.intent.locationId,
          unconfirmedLink.intent.linkTo,
          unconfirmedLink.intent.artifactId,
          false,
        );
      }
    }

    for (const link of gameUIManager.getLinks()) {
      this.drawVoyagePath(link.from, link.to, link.artifactId, true);
    }
  }

  private drawVoyagePath(
    from: LocationId,
    to: LocationId,
    artifactId: ArtifactId,
    confirmed: boolean,
  ) {
    const { context: gameUIManager } = this.renderer;

    const fromLoc = gameUIManager.getLocationOfPlanet(from);
    const fromPlanet = gameUIManager.getPlanetWithId(from);
    const toLoc = gameUIManager.getLocationOfPlanet(to);
    const toPlanet = gameUIManager.getPlanetWithId(to);

    if (!fromPlanet || !fromLoc || !toLoc || !toPlanet) {
      return;
    }

    const artifact = gameUIManager.getArtifactWithId(artifactId);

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
