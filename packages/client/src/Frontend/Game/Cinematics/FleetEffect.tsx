import { CursorState } from "@df/types";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import styled from "styled-components";

import Viewport from "../Viewport";
import { duration, type Playback } from "./director";
import { soundtrack } from "./soundtrack";

const Layer = styled.div`
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 1;

  & > canvas {
    position: absolute;
    width: 160px;
    height: 160px;
    transform: translate(-50%, -50%);
  }
`;

const size = 160;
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
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 9;
  ctx.lineWidth = 1.5;

  for (let i = 0; i < 7; i++) {
    const flight = clamp((time - i * 0.1) / 1.7);
    const angle = support ? (i * tau) / 7 : Math.PI + (i - 3) * 0.2;
    const distance = radius * (0.85 + 0.85 * (1 - flight));
    const tail = distance + 4 + 9 * (1 - flight);
    ctx.globalAlpha = opacity * Math.sin(flight * Math.PI);
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * tail, Math.sin(angle) * tail);
    ctx.lineTo(Math.cos(angle) * distance, Math.sin(angle) * distance);
    ctx.stroke();
  }

  for (let i = 0; i < 2; i++) {
    const wave = clamp(hit * 1.45 - i * 0.23);
    const ring = radius * (support ? 1.45 - wave * 0.55 : 0.85 + wave * 0.65);
    ctx.globalAlpha = opacity * Math.sin(wave * Math.PI) * (i ? 0.55 : 1);
    ctx.beginPath();
    ctx.arc(0, 0, ring, 0, tau);
    ctx.stroke();
  }

  ctx.globalAlpha = opacity * Math.sin(hit * Math.PI) * 0.8;
  for (let i = 0; i < 16; i++) {
    const angle = (i * tau) / 16;
    const distance =
      radius * (0.9 + (support ? 1 - hit : hit) * (0.25 + (i % 3) * 0.16));
    ctx.beginPath();
    ctx.arc(
      Math.cos(angle) * distance,
      Math.sin(angle) * distance,
      1.6 - hit,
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
    const radius = shot.radius ?? view.canvasToWorldDist(19);
    if (
      shot.target &&
      !shot.preview &&
      !view.isPanning &&
      !view.mousedownCoords &&
      !ui.isSendingForces() &&
      !ui.isPickingWormholeTarget() &&
      !ui.getIsChoosingTargetPlanet() &&
      ui.getModalManager().getCursorState() !== CursorState.TargetingExplorer
    ) {
      view.focus(
        target,
        Math.min(
          view.widthInWorldUnits,
          view.maxWorldWidth / 2,
          (radius * view.viewportWidth) / 16,
        ),
      );
    }

    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    surface.width = surface.height = size * ratio;
    ctx.scale(ratio, ratio);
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
      drawFleet(
        ctx,
        run.time,
        end,
        Math.max(13, Math.min(37, view.worldToCanvasDist(radius))),
        shot.kind === "support",
      );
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
        <Layer aria-hidden="true">
          <canvas ref={canvas} />
        </Layer>,
        map,
      )
    : null;
}
