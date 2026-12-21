import {
  type PinkZone,
  type PinkZoneRendererType,
  RendererType,
  RenderZIndex,
  TextAlign,
  TextAnchor,
} from "@df/types";

import { t } from "@frontend/i18n/locale";
import {
  bombFlightPosition,
  BOMB_DESTROY_WINDOW,
} from "@frontend/Utils/bombPlan";
import { engineConsts } from "../EngineConsts";
import type { Renderer, RendererGameContext } from "../Renderer";
import type { GameGLManager } from "../WebGL/GameGLManager";

const { pinkA } = engineConsts.colors;

export class PinkZoneRenderer implements PinkZoneRendererType {
  rendererType = RendererType.PinkZone;
  gl: GameGLManager;
  context: RendererGameContext;
  renderer: Renderer;

  constructor(glManager: GameGLManager) {
    this.gl = glManager;
    this.renderer = glManager.renderer;
    this.context = glManager.renderer.context;
  }

  queuePinkZones(): void {
    const { circleRenderer: cR, lineRenderer: lR } = this.renderer;
    const curTick = this.context.getCurrentTick();
    const phase = this.renderer.now / 1000;
    for (const zone of this.context.getPinkZones()) {
      const launchBase = this.context.getLocationOfPlanet(zone.launchPlanet);
      if (zone.arrivalTick === 0 && launchBase) {
        lR.queueLineWorld(
          launchBase.coords,
          zone.coords,
          pinkA,
          2,
          RenderZIndex.Voyages,
          true,
        );
        cR.queueCircleWorld(zone.coords, zone.radius, pinkA, 2, 1, true);
        const wave = (phase * 0.7) % 1;
        cR.queueCircleWorld(
          zone.coords,
          zone.radius * (1.17 - wave * 0.17),
          [255, 72, 155, Math.round(155 * Math.sin(wave * Math.PI))],
          1,
        );
      } else if (curTick < zone.arrivalTick && launchBase) {
        cR.queueCircleWorld(zone.coords, zone.radius, pinkA, 2);
        this.drawBombOnFly(zone);
      } else if (
        zone.arrivalTick > 0 &&
        curTick >= zone.arrivalTick &&
        curTick < zone.arrivalTick + BOMB_DESTROY_WINDOW
      ) {
        const left = zone.arrivalTick + BOMB_DESTROY_WINDOW - curTick;
        cR.queueCircleWorld(
          zone.coords,
          zone.radius,
          [255, 96, 173, 140],
          2,
          1,
          true,
        );
        cR.queueCircleWorld(
          zone.coords,
          zone.radius,
          [255, 185, 218, 235],
          3,
          left / BOMB_DESTROY_WINDOW,
        );
        this.renderer.textRenderer.queueTextWorld(
          left + " tick",
          zone.coords,
          [255, 189, 218, 255],
          0,
          TextAlign.Center,
          TextAnchor.Top,
        );
      }
    }
  }

  drawBombOnFly(zone: PinkZone): void {
    const { context, now, lineRenderer, overlay2dRenderer } = this.renderer;
    const origin = context.getLocationOfPlanet(zone.launchPlanet)?.coords;
    if (!origin) return;
    const view = this.renderer.getViewport();
    const tick = context.getCurrentTick();
    // Interpolate only within the current chain second. A paused clock
    // returns now for the current tick, so the projectile stays in place.
    const elapsed = Math.min(
      999,
      Math.max(0, now - context.convertTickToMs(tick)),
    );
    const remainingMs =
      context.convertTickToMs(zone.arrivalTick) - context.convertTickToMs(tick);
    const subTick =
      remainingMs > 0 ? (elapsed * (zone.arrivalTick - tick)) / remainingMs : 0;
    const pos = bombFlightPosition(
      origin,
      zone.coords,
      zone.launchTick,
      zone.arrivalTick,
      tick + subTick,
    );
    lineRenderer.queueLineWorld(
      origin,
      pos,
      [255, 73, 159, 235],
      2,
      RenderZIndex.Voyages,
      false,
    );
    lineRenderer.queueLineWorld(
      pos,
      zone.coords,
      [255, 162, 208, 195],
      1,
      RenderZIndex.Voyages,
      true,
    );
    const point = view.worldToCanvasCoords(pos);
    if (
      point.x < -130 ||
      point.y < -90 ||
      point.x > view.viewportWidth + 130 ||
      point.y > view.viewportHeight + 90
    )
      return;
    const a = view.worldToCanvasCoords(origin);
    const b = view.worldToCanvasCoords(zone.coords);
    overlay2dRenderer.queueFlight(() => {
      const c = overlay2dRenderer.ctx;
      c.save();
      c.translate(point.x, point.y);
      c.save();
      c.rotate(Math.atan2(b.y - a.y, b.x - a.x));
      const tail = Math.min(82, Math.hypot(point.x - a.x, point.y - a.y));
      if (tail > 1) {
        const g = c.createLinearGradient(-tail, 0, 0, 0);
        g.addColorStop(0, "#fc197500");
        g.addColorStop(0.72, "#ff3397bd");
        g.addColorStop(1, "#fff0fe");
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(-tail, 0);
        c.lineTo(0, -7);
        c.lineTo(0, 7);
        c.fill();
      }
      // A dark rim keeps the projectile readable over bright ice and lava.
      c.fillStyle = "#210e2a";
      c.beginPath();
      c.arc(0, 0, 13, 0, 2 * Math.PI);
      c.fill();
      c.shadowColor = "#ff097c";
      c.shadowBlur = 12;
      c.fillStyle = "#ab095c";
      c.strokeStyle = "#ff86c8";
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, 10, 0, 2 * Math.PI);
      c.fill();
      c.stroke();
      c.fillStyle = "white";
      c.beginPath();
      c.arc(0, 0, 4 + Math.sin(now * 0.009), 0, 2 * Math.PI);
      c.fill();
      c.strokeStyle = "#ffd8fa";
      c.beginPath();
      c.ellipse(0, 0, 15, 5, now * 0.002, 0, 2 * Math.PI);
      c.stroke();
      c.restore();
      const seconds = Math.ceil(Math.max(0, remainingMs - elapsed) / 1000);
      const label =
        t("粉红炸弹") +
        " " +
        Math.min(
          99,
          Math.floor(
            ((tick - zone.launchTick) * 100) /
              (zone.arrivalTick - zone.launchTick),
          ),
        ) +
        "% · " +
        Math.floor(seconds / 60) +
        ":" +
        String(seconds % 60).padStart(2, "0");
      c.font = "bold 13px system-ui";
      c.textAlign = "center";
      c.textBaseline = "middle";
      const x = Math.min(
          view.viewportWidth - point.x - 77,
          Math.max(77 - point.x, 0),
        ),
        y = point.y < 48 ? 32 : -32;
      c.lineWidth = 4;
      c.strokeStyle = "#180920";
      c.strokeText(label, x, y);
      c.fillStyle = "#ffb5da";
      c.fillText(label, x, y);
      c.fillStyle = "#371837";
      c.fillRect(x - 53, y + 11, 106, 4);
      c.fillStyle = "#ff61b2";
      c.fillRect(x - 53, y + 11, 106 * pos.ratio, 4);
      c.restore();
    }, "bomb");
  }

  flush(): void {
    const { circleRenderer: cR } = this.renderer;
    cR.flush();
  }
}
