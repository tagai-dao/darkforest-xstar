import { CursorState } from "@df/types";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import styled from "styled-components";

import Viewport from "../Viewport";
import { cannonFrame } from "./cannonCamera";
import { drawCannon } from "./cannonEffect";
import { drawPinkBomb } from "./pinkBombEffect";
import { duration, isBombKind, isCannonKind, type Playback } from "./director";
import { drawBloom } from "./bloomEffect";
import { drawKill } from "./killEffect";
import { fleetGeometry } from "./fleetGeometry";
import { soundtrack } from "./soundtrack";

const Layer = styled.div`
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 1;

  & > canvas {
    position: absolute;
    transform: translate(-50%, -50%);
  }
`;

const tau = 2 * Math.PI;
const clamp = (n: number) => Math.max(0, Math.min(1, n));

function drawFleet(
  ctx: CanvasRenderingContext2D,
  time: number,
  end: number,
  radius: number,
  support: boolean,
) {
  const color = support ? "#57ffe1" : "#ff842c";
  const hit = clamp((time - 1.7) / 1.5);
  const opacity = clamp(time / 0.2) * clamp((end - time) / 0.35);
  ctx.save();
  const weight = Math.min(3, 1.5 + radius / 65);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 9;
  ctx.lineWidth = support ? 1.5 : weight;
  if (!support) ctx.lineCap = "round";

  for (let i = 0; i < 7; i++) {
    const flight = clamp((time - i * 0.1) / 1.7);
    const angle = support ? (i * tau) / 7 : Math.PI + (i - 3) * 0.2;
    const distance = support
      ? radius * (0.85 + 0.85 * (1 - flight))
      : radius * 0.98 + (radius * 0.78 + 66) * (1 - flight);
    const tail =
      distance + (support ? 4 + 9 * (1 - flight) : 9 + 22 * (1 - flight));
    ctx.globalAlpha = opacity * Math.sin(flight * Math.PI);
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * tail, Math.sin(angle) * tail);
    ctx.lineTo(Math.cos(angle) * distance, Math.sin(angle) * distance);
    ctx.stroke();
    if (!support) {
      ctx.fillStyle = "#fff3bd";
      ctx.beginPath();
      ctx.arc(
        Math.cos(angle) * distance,
        Math.sin(angle) * distance,
        weight,
        0,
        tau,
      );
      ctx.fill();
    }
  }

  for (let i = 0; i < 2; i++) {
    const wave = clamp(hit * 1.45 - i * 0.23);
    const ring = support
      ? radius * (1.45 - wave * 0.55)
      : radius + (radius * 0.55 + 36) * wave;
    if (!support) {
      ctx.strokeStyle = i ? "#ffe49c" : "#ff6326";
      ctx.lineWidth = weight * (1.65 - 0.85 * wave);
    }
    ctx.globalAlpha = opacity * Math.sin(wave * Math.PI) * (i ? 0.55 : 1);
    ctx.beginPath();
    ctx.arc(0, 0, ring, 0, tau);
    ctx.stroke();
  }

  ctx.globalAlpha = opacity * Math.sin(hit * Math.PI) * 0.8;
  const count = support ? 16 : Math.min(72, 20 + Math.floor(radius / 3));
  for (let i = 0; i < count; i++) {
    const angle = (i * tau) / count;
    const distance = support
      ? radius * (0.9 + (1 - hit) * (0.25 + (i % 3) * 0.16))
      : radius + hit * (radius * 0.5 + 42) * (0.6 + (i % 5) * 0.14);
    if (!support) ctx.fillStyle = i % 2 ? "#ff842c" : "#fff3bd";
    ctx.beginPath();
    ctx.arc(
      Math.cos(angle) * distance,
      Math.sin(angle) * distance,
      support ? 1.6 - hit : weight * (1.25 - hit),
      0,
      tau,
    );
    ctx.fill();
  }
  ctx.restore();
}

export function FleetEffect({
  volume,
  run,
  done,
}: {
  volume: number;
  run: Playback;
  done: () => void;
}) {
  const view = Viewport.instance;
  const canvas = useRef<HTMLCanvasElement>(null);
  const level = useRef(volume);
  level.current = volume;

  useEffect(() => {
    const surface = canvas.current;
    const ctx = surface?.getContext("2d");
    if (!view || !surface || !ctx) {
      done();
      return;
    }

    const { shot } = run;
    const ui = view.gameUIManager;
    const end = duration(run);
    const target = shot.target ?? view.getViewportPosition();
    const bloom = shot.kind === "bloom";
    const bomb = isBombKind(shot.kind) || isCannonKind(shot.kind);
    const radius =
      shot.radius ?? view.canvasToWorldDist(bloom || bomb ? 68 : 19);
    const destination =
      shot.kind === "cannonFire" || shot.kind === "bombLaunch"
        ? shot.destination
        : undefined;
    const initial = view.worldToCanvasCoords(target);
    const inFrame =
      initial.x > 70 &&
      initial.x < view.viewportWidth - 70 &&
      initial.y > 70 &&
      initial.y < view.viewportHeight - 70;
    if (
      shot.target &&
      !shot.preview &&
      (destination || !(bloom || bomb) || !inFrame) &&
      !view.isPanning &&
      !view.mousedownCoords &&
      !ui.isSendingForces() &&
      !ui.isPickingWormholeTarget() &&
      !ui.getIsChoosingTargetPlanet() &&
      ui.getModalManager().getCursorState() !== CursorState.TargetingExplorer
    ) {
      if (destination) {
        const frame = cannonFrame(
          target,
          destination,
          radius,
          view.viewportWidth,
          view.viewportHeight,
        );
        view.focus(frame.center, frame.width);
      } else
        view.focus(
          target,
          Math.min(
            view.widthInWorldUnits,
            view.maxWorldWidth / 2,
            (radius * view.viewportWidth) / (bloom || bomb ? 50 : 16),
          ),
        );
    }

    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const kills = shot.kind === "attack" ? shot.kills : undefined;
    const support = shot.kind === "support";
    let extent = 0;
    const audio = soundtrack(run);
    audio.prepare(level.current);
    let frame = 0;
    let start: number | undefined;
    const hidden = () => {
      if (document.hidden) done();
    };
    const draw = (now: number) => {
      start ??= now;
      run.time = (now - start) / 1000;
      if (run.time >= end || run.closing || view !== Viewport.instance) {
        done();
        return;
      }

      const point = view.worldToCanvasCoords(target);
      surface.style.left = `${point.x}px`;
      surface.style.top = `${point.y}px`;
      const geometry = fleetGeometry(
        shot.kind === "cannonFire"
          ? Math.max(44, view.worldToCanvasDist(radius))
          : view.worldToCanvasDist(radius),
        support,
        !!kills,
        Math.min(view.viewportWidth, view.viewportHeight),
      );
      if (extent !== geometry.size) {
        extent = geometry.size;
        surface.style.width = surface.style.height = extent + "px";
        surface.width = surface.height = Math.min(
          1536,
          Math.ceil(extent * ratio),
        );
        const scale = surface.width / extent;
        ctx.setTransform(
          scale,
          0,
          0,
          scale,
          surface.width / 2,
          surface.height / 2,
        );
      }
      ctx.clearRect(-extent / 2, -extent / 2, extent, extent);
      if (isCannonKind(shot.kind))
        drawCannon(
          ctx,
          shot.kind,
          run.time,
          geometry.radius,
          end,
          "heading" in shot ? shot.heading : undefined,
          shot.preview,
        );
      else if (isBombKind(shot.kind))
        drawPinkBomb(
          ctx,
          shot.kind,
          run.time,
          geometry.radius,
          end,
          "heading" in shot ? shot.heading : undefined,
          shot.preview,
        );
      else if (bloom)
        drawBloom(ctx, run.time, geometry.radius, end, shot.preview);
      else if (kills)
        drawKill(
          ctx,
          run.time,
          geometry.radius,
          kills,
          end,
          Math.min(geometry.radius + 64, Math.max(24, point.y - 28)),
        );
      else drawFleet(ctx, run.time, end, geometry.radius, support);
      audio.update(level.current);
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", hidden);
      audio.stop();
    };
  }, [view, run, done]);

  const map = view?.canvas.parentElement;
  return map
    ? createPortal(
        <Layer aria-hidden="true" data-effect={run.shot.kind}>
          <canvas ref={canvas} />
        </Layer>,
        map,
      )
    : null;
}
