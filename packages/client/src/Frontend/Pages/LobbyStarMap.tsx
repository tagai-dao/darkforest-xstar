import { getFleetSprite } from "@df/renderer/FleetSprites";
import { useEffect, useRef } from "react";

import { type Body, createPlanets } from "./lobbyPlanets";
import styles from "./LobbyScene.module.css";

const tau = Math.PI * 2;
const cyan = "#70ffea";
const amber = "#ffad68";
const violet = "#c0a6ff";

// The lobby is an illustrated sector, independent of the player's saved map.
function sector(width: number, height: number): Body[] {
  const mobile = width <= 600;
  const lowerOrbit = Math.min(0.68, 1 - 225 / height);
  const size = mobile
    ? Math.min(width * 0.19, height * 0.1)
    : Math.min(width * 0.125, height * 0.183);
  const layout = mobile
    ? [
        [0.58, 0.505, 1, 0],
        [0.135, lowerOrbit, 0.36, 1],
        [0.855, 0.313, 0.25, 2],
        [0.88, lowerOrbit, 0.205, 3],
        [0.105, 0.404, 0.165, 3],
        [0.93, 0.55, 0.068, 2],
        [0.33, 0.367, 0.055, 1],
      ]
    : [
        [0.725, 0.475, 1, 0],
        [0.455, 0.77, 0.345, 1],
        [0.55, 0.178, 0.24, 2],
        [0.921, 0.796, 0.22, 3],
        [0.973, 0.26, 0.158, 1],
        [0.654, 0.876, 0.105, 2],
        [0.357, 0.1, 0.078, 3],
        [0.352, 0.93, 0.099, 2],
        [0.827, 0.157, 0.08, 3],
        [0.414, 0.535, 0.077, 3],
        [0.959, 0.561, 0.071, 2],
        [0.577, 0.934, 0.048, 1],
      ];
  return layout.map(([x, y, r, kind]) => ({
    x: x * width,
    y: y * height,
    radius: r * size,
    kind,
  }));
}

type Context = CanvasRenderingContext2D;

function orbit(
  ctx: Context,
  planet: Body,
  color: string,
  time: number,
  main: boolean,
) {
  const r = planet.radius * (main ? 1.21 : 1.36);
  ctx.save();
  ctx.translate(planet.x, planet.y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.36;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, tau);
  ctx.stroke();
  ctx.rotate(time * 0.034);
  ctx.setLineDash([1, main ? 5 : 4]);
  ctx.beginPath();
  ctx.arc(0, 0, r + 5, 0, tau);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.9;
  for (let i = 0; i < 4; i++) {
    ctx.rotate(tau / 4);
    ctx.lineWidth = main ? 2 : 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0.03, 0.29);
    ctx.stroke();
    ctx.fillRect(r - 3, -0.5, 7, 1);
  }
  ctx.rotate(time * 0.075 + 1.9);
  ctx.shadowColor = color;
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.arc(r, 0, main ? 3 : 2, 0, tau);
  ctx.fill();
  ctx.restore();
}

function route(
  ctx: Context,
  from: Body,
  to: Body,
  bend: number,
  progress: number,
  color: string,
  major = false,
) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const controlX = from.x + dx * 0.5 - dy * bend;
  const controlY = from.y + dy * 0.5 + dx * bend;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.quadraticCurveTo(controlX, controlY, to.x, to.y);
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.14;
  ctx.lineWidth = major ? 5 : 3;
  ctx.stroke();
  ctx.globalAlpha = major ? 0.8 : 0.58;
  ctx.lineWidth = major ? 1.4 : 1;
  ctx.stroke();
  ctx.setLineDash([2, 12]);
  ctx.lineDashOffset = -progress * 84;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "white";
  ctx.stroke();

  const ship = getFleetSprite(major ? "capital" : "medium");
  if (ship) {
    // Position and heading use the same quadratic as the route.
    // Only traverse the exposed part of each arc. Fade at departure and arrival.
    const length = Math.hypot(dx, dy);
    const phase = progress % 1;
    const t =
      (from.radius + phase * (length - from.radius - to.radius)) / length;
    const f = 2 * bend * t * (1 - t);
    ctx.translate(from.x + dx * t - dy * f, from.y + dy * t + dx * f);
    const slope = 2 * bend * (1 - 2 * t);
    ctx.rotate(Math.atan2(dy + dx * slope, dx - dy * slope));
    const w = Math.min(ship.width * 1.12, length * 0.14);
    ctx.globalAlpha = Math.min(1, phase * 8, (1 - phase) * 8);
    ctx.setLineDash([]);
    const plume = ctx.createLinearGradient(-w * 2.5, 0, -w * 0.28, 0);
    plume.addColorStop(0, color + "00");
    plume.addColorStop(0.8, color);
    plume.addColorStop(1, "white");
    ctx.shadowColor = color;
    ctx.shadowBlur = 7;
    ctx.fillStyle = plume;
    ctx.beginPath();
    ctx.moveTo(-w * 2.5, 0);
    ctx.lineTo(-w * 0.28, w * 0.107);
    ctx.lineTo(-w * 0.28, -w * 0.107);
    ctx.fill();
    ctx.shadowBlur = 3;
    ctx.drawImage(ship.image, -w / 2, -w / 3, w, (w * 2) / 3);
    if (major) {
      const escort = getFleetSprite("light");
      if (escort) {
        for (const offset of [-0.44, 0.44]) {
          const y = w * offset;
          ctx.fillStyle = "#baffff";
          ctx.fillRect(-1.4 * w, y - 0.5, 0.56 * w, 1);
          ctx.drawImage(
            escort.image,
            -0.96 * w,
            y - 0.16 * w,
            0.48 * w,
            0.32 * w,
          );
        }
      }
    }
  }
  ctx.restore();
}

function drawChart(
  ctx: Context,
  bodies: Body[],
  time: number,
  mobile: boolean,
) {
  const [home, fire, ice, mint, moon] = bodies;
  route(ctx, fire, home, 0.22, 0.36 + time / 14, cyan, true);
  route(ctx, home, ice, 0.26, 0.35 + time / 18, violet);
  route(ctx, mint, home, -0.23, 0.23 + time / 12, cyan);
  route(ctx, moon, home, 0.16, 0.48 + time / 15, amber);
  if (!mobile) {
    route(ctx, fire, bodies[5], 0.12, 0.63 + time / 11, violet);
    route(ctx, bodies[6], ice, -0.21, 0.33 + time / 16, cyan);
    route(ctx, bodies[7], fire, -0.11, 0.44 + time / 9, amber);
    route(ctx, bodies[5], mint, 0.17, 0.28 + time / 17, cyan);
    route(ctx, bodies[10], moon, -0.12, 0.7 + time / 13, violet);
  }
  orbit(ctx, home, cyan, time, true);
  orbit(ctx, fire, amber, time, false);
  orbit(ctx, ice, violet, time, false);
  orbit(ctx, mint, cyan, time, false);
  if (mobile) return;

  ctx.save();
  ctx.font = "600 12px system-ui, sans-serif";
  ctx.letterSpacing = "2.2px";
  ctx.textAlign = "center";
  ctx.shadowColor = "#020520";
  ctx.shadowBlur = 4;
  for (const [i, name] of ["ARCADIA", "IGNIS", "VEGA", "TETHYS"].entries()) {
    const body = bodies[i];
    const y = body.y + (i === 0 ? 1.21 : 1.36) * body.radius + 24;
    ctx.fillStyle = "#e5faff";
    ctx.fillText(name, body.x, y);
  }
  ctx.restore();
}

export function LobbyStarMap() {
  const root = useRef<HTMLDivElement>(null);
  const chart = useRef<HTMLCanvasElement>(null);
  const planets = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const container = root.current!;
    const overlay = chart.current!;
    const canvas = planets.current!;
    const ctx = overlay.getContext("2d");
    if (!ctx) {
      container.dataset.fallback = "";
      return;
    }
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const image = new Image();
    let renderer: ReturnType<typeof createPlanets>;
    let frame = 0;
    let active = false;
    let width = 0,
      height = 0;
    let bodies: Body[] = [];
    let last = 0,
      elapsed = 0;
    function draw() {
      if (!renderer || !width || !height || !ctx) return;
      ctx.clearRect(0, 0, width, height);
      drawChart(ctx, bodies, elapsed, width <= 600);
      renderer.draw(bodies, width, height, elapsed);
    }
    function animate(now: number) {
      if (now - last >= 1000 / 30 - 1) {
        elapsed += Math.min(0.08, (now - last) / 1000);
        last = now;
        draw();
      }
      frame = requestAnimationFrame(animate);
    }
    function update() {
      cancelAnimationFrame(frame);
      if (!renderer || !active || document.hidden) return;
      width = container.clientWidth;
      height = container.clientHeight;
      if (!width || !height) return;
      const ratio = Math.min(
        window.devicePixelRatio,
        3,
        Math.sqrt(8400000 / (width * height)),
      );
      for (const layer of [canvas, overlay]) {
        layer.width = Math.round(width * ratio);
        layer.height = Math.round(height * ratio);
      }
      ctx?.setTransform(
        overlay.width / width,
        0,
        0,
        overlay.height / height,
        0,
        0,
      );
      bodies = sector(width, height);
      last = performance.now();
      draw();
      if (!motion.matches) frame = requestAnimationFrame(animate);
    }
    function fallback() {
      cancelAnimationFrame(frame);
      renderer?.dispose();
      renderer = undefined;
      container.dataset.fallback = "";
    }
    function initialize() {
      renderer = createPlanets(canvas, image);
      if (!renderer) return fallback();
      delete container.dataset.fallback;
      update();
    }
    function lost(event: Event) {
      event.preventDefault();
      fallback();
    }
    const resize = new ResizeObserver(update);
    const visibility = new IntersectionObserver(([entry]) => {
      active = entry.isIntersecting;
      update();
    });
    resize.observe(container);
    visibility.observe(container);
    motion.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", initialize);
    image.onload = initialize;
    image.onerror = fallback;
    image.src = "/lobby-ocean.webp";
    return () => {
      image.onload = image.onerror = null;
      resize.disconnect();
      visibility.disconnect();
      motion.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", initialize);
      cancelAnimationFrame(frame);
      renderer?.dispose();
    };
  }, []);
  return (
    <div ref={root} className={styles.map} aria-hidden="true">
      <canvas ref={chart} />
      <canvas ref={planets} />
    </div>
  );
}
