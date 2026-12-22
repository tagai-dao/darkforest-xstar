import { useEffect, useRef, useState } from "react";
import type { Chunk, WorldCoords } from "@df/types";
import styled from "styled-components";
import { GameToolbarButton } from "@frontend/Components/GameToolbarButton";
import { mapPanel } from "@frontend/Styles/mapPanel";

const Chart = styled.div`
  ${mapPanel}
  box-sizing: border-box;
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: radial-gradient(ellipse at center, #101c354d, #090f247d);
  canvas {
    display: block;
    width: 100%;
    height: 100%;
    touch-action: none;
    cursor: crosshair;
  }
  canvas:active {
    cursor: grabbing;
  }
  .radar {
    position: absolute;
    width: min(54%, 280px);
    aspect-ratio: 1;
    pointer-events: none;
    border-radius: 50%;
    transform: translate(-50%, -50%);
    border: 1px solid #67ffe54d;
    background: repeating-radial-gradient(
      circle,
      transparent 0 32px,
      #65ffdd30 33px 34px
    );
  }
  .radar::after {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: conic-gradient(
      from 270deg,
      transparent,
      #54ffd34a 86deg,
      #9bffee 90deg,
      transparent 91deg
    );
    animation: sweep 2.2s linear infinite;
  }
  @keyframes sweep {
    to {
      transform: rotate(360deg);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .radar::after {
      animation: none;
    }
  }
  .scanning {
    position: absolute;
    top: 12px;
    left: 50%;
    transform: translateX(-50%);
    border-radius: 20px;
    color: #93ffdf;
    background: #041c24e8;
    padding: 7px 16px;
    font: 600 14px system-ui;
    pointer-events: none;
    white-space: nowrap;
  }
  .cursor {
    position: absolute;
    pointer-events: none;
    color: #e4fbff;
    font: clamp(10px, 3vw, 13px) monospace;
    background: #04121ff2;
    border: 1px solid #59849b;
    border-radius: 5px;
    padding: 6px 9px;
    white-space: nowrap;
  }
  footer {
    position: absolute;
    bottom: 10px;
    left: 10px;
    right: 10px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    pointer-events: none;
    gap: 6px;
  }
  output,
  nav {
    background: #121833eb;
    border: 1px solid #6169a2;
    border-radius: 8px;
    font: 13px monospace;
    display: flex;
    align-items: center;
    white-space: nowrap;
  }
  output {
    padding: 9px;
    color: #bcecff;
  }
  nav {
    color: #d9f6ff;
    pointer-events: auto;
    gap: 4px;
    padding: 4px;
  }
  nav button {
    min-height: 32px;
    min-width: 36px;
    padding: 0 8px;
    font: inherit;
  }
  @media (max-width: 520px) {
    .radar {
      position: absolute;
      width: min(54%, 280px);
      aspect-ratio: 1;
      pointer-events: none;
      border-radius: 50%;
      transform: translate(-50%, -50%);
      border: 1px solid #67ffe54d;
      background: repeating-radial-gradient(
        circle,
        transparent 0 32px,
        #65ffdd30 33px 34px
      );
    }
    .radar::after {
      content: "";
      position: absolute;
      inset: 0;
      border-radius: 50%;
      background: conic-gradient(
        from 270deg,
        transparent,
        #54ffd34a 86deg,
        #9bffee 90deg,
        transparent 91deg
      );
      animation: sweep 2.2s linear infinite;
    }
    @keyframes sweep {
      to {
        transform: rotate(360deg);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .radar::after {
        animation: none;
      }
    }
    .scanning {
      position: absolute;
      top: 12px;
      left: 50%;
      transform: translateX(-50%);
      border-radius: 20px;
      color: #93ffdf;
      background: #041c24e8;
      padding: 7px 16px;
      font: 600 14px system-ui;
      pointer-events: none;
      white-space: nowrap;
    }
    .cursor {
      position: absolute;
      pointer-events: none;
      color: #e4fbff;
      font: clamp(10px, 3vw, 13px) monospace;
      background: #04121ff2;
      border: 1px solid #59849b;
      border-radius: 5px;
      padding: 6px 9px;
      white-space: nowrap;
    }
    footer {
      flex-wrap: wrap;
    }
    output,
    nav {
      font-size: 11px;
    }
    nav {
      margin-left: auto;
    }
    nav button {
      min-width: 30px;
      padding: 0 5px;
    }
  }
`;
const inner = 75000;
const outer = 87500;
const innerDisplay = 38000;

// Map the inner disk and the playable band separately, preserving bearings.
function radial(point: WorldCoords, from: number, to: number) {
  const r = Math.hypot(point.x, point.y);
  if (r === 0 || r >= outer) return point;
  const mapped =
    r <= from
      ? (r * to) / from
      : to + ((r - from) * (outer - to)) / (outer - from);
  return { x: (point.x * mapped) / r, y: (point.y * mapped) / r };
}
export function project(point: WorldCoords) {
  return radial(point, inner, innerDisplay);
}
export function unproject(point: WorldCoords) {
  const { x, y } = radial(point, innerDisplay, inner);
  return { x: Math.round(x), y: Math.round(y) };
}
export function inRing({ x, y }: WorldCoords) {
  const radius = Math.hypot(x, y);
  return (
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    radius > inner &&
    radius < outer
  );
}
const origin = { x: 0, y: 0 };
const overview = { ...origin, zoom: 1 };
export function SpawnMap({
  searching,
  areas,
  point,
  candidate,
  disabled,
  select,
}: {
  searching: boolean;
  areas: Chunk["chunkFootprint"][];
  point: WorldCoords;
  candidate?: WorldCoords;
  disabled: boolean;
  select: (p: WorldCoords) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, resize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState(overview);
  const [hover, setHover] = useState<WorldCoords>();
  const [invalid, warn] = useState(false);
  const animation = useRef<number>();
  function stopZoom() {
    if (animation.current !== undefined)
      cancelAnimationFrame(animation.current);
    animation.current = undefined;
  }
  useEffect(() => {
    if (!searching) return;
    const target = project(point);
    const start = performance.now();
    const endZoom = Math.max(128, view.zoom);
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    function animate(now: number) {
      const t = reduced ? 1 : Math.min(1, Math.max(0, (now - start) / 650));
      const ease = t * t * (3 - 2 * t);
      const zoom = view.zoom * (endZoom / view.zoom) ** ease;
      const remaining = ((1 - ease) * view.zoom) / zoom;
      setView({
        zoom,
        x: target.x + (view.x - target.x) * remaining,
        y: target.y + (view.y - target.y) * remaining,
      });
      if (t < 1) animation.current = requestAnimationFrame(animate);
    }
    animation.current = requestAnimationFrame(animate);
    return stopZoom;
  }, [searching]);
  const clicked = useRef<WorldCoords>();
  const drag = useRef<{
    x: number;
    y: number;
    start: typeof overview;
    moved: boolean;
  }>();
  const { w, h } = size;
  const scale = (Math.min(w - 32, h - 56) / 196000) * view.zoom;
  const focus = candidate ?? point;
  const valid = inRing(focus);
  const px = (x: number) => w / 2 + (x - view.x) * scale;
  const py = (y: number) => h / 2 - (y - view.y) * scale;
  function displayPoint(x: number, y: number) {
    return {
      x: view.x + (x - w / 2) / scale,
      y: view.y - (y - h / 2) / scale,
    };
  }
  const cursor =
    hover && scale > 0 ? unproject(displayPoint(hover.x, hover.y)) : undefined;
  function zoom(
    factor: number,
    anchor = valid ? project(focus) : origin,
    center = true,
  ) {
    stopZoom();
    const next = Math.max(1, Math.min(512, view.zoom * factor));
    const ratio = view.zoom / next;
    setView(
      next === 1
        ? overview
        : {
            zoom: next,
            x: center ? anchor.x : anchor.x + (view.x - anchor.x) * ratio,
            y: center ? anchor.y : anchor.y + (view.y - anchor.y) * ratio,
          },
    );
    if (center) setHover(undefined);
    warn(false);
  }
  useEffect(() => {
    const el = canvas.current!;
    const observer = new ResizeObserver(() =>
      resize({ w: el.clientWidth, h: el.clientHeight }),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (
      valid &&
      view.zoom > 1 &&
      (clicked.current?.x !== focus.x || clicked.current?.y !== focus.y)
    ) {
      setView((v) => ({ ...v, ...project(focus) }));
    }
    clicked.current = undefined;
    warn(false);
  }, [focus.x, focus.y]);
  useEffect(() => {
    const el = canvas.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom(
        e.deltaY < 0 ? 1.5 : 1 / 1.5,
        displayPoint(hover?.x ?? e.offsetX, hover?.y ?? e.offsetY),
        false,
      );
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  });
  useEffect(() => {
    if (scale <= 0) return;
    const el = canvas.current!;
    const dpr = window.devicePixelRatio || 1;
    if (el.width !== Math.round(w * dpr)) el.width = Math.round(w * dpr);
    if (el.height !== Math.round(h * dpr)) el.height = Math.round(h * dpr);
    const ctx = el.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const line = (
      x: number,
      y: number,
      x2: number,
      y2: number,
      color: string,
    ) => {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };
    const circle = (
      x: number,
      y: number,
      r: number,
      color: string,
      width = 1,
    ) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * Math.PI);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
      ctx.lineWidth = 1;
    };
    const cx = px(0),
      cy = py(0);
    circle(
      cx,
      cy,
      ((outer + innerDisplay) * scale) / 2,
      "#29c6db44",
      (outer - innerDisplay) * scale,
    );
    ctx.font = "12px monospace";
    ctx.fillStyle = "#bce1ed";
    ctx.textAlign = "center";
    const spacing =
      [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2500, 5000, 12500].find(
        (n) => (n * scale * (outer - innerDisplay)) / (outer - inner) >= 45,
      ) ?? 12500;
    for (let radius = inner; radius <= outer; radius += spacing) {
      const r = project({ x: radius, y: 0 }).x * scale;
      circle(cx, cy, r, "#95e8fa45");
      if (cx > 30 && cx < w - 30 && cy - r > 10)
        ctx.fillText(String(radius), cx, cy - r + 5);
    }
    for (const r of [innerDisplay, outer]) circle(cx, cy, r * scale, "#6beaf3");
    const rays = Math.min(720, 24 * 2 ** Math.floor(Math.log2(view.zoom)));
    for (let i = 0; i < rays; i++) {
      const angle = (i * 2 * Math.PI) / rays;
      const dx = Math.cos(angle) * scale,
        dy = Math.sin(angle) * scale;
      line(
        cx + innerDisplay * dx,
        cy + innerDisplay * dy,
        cx + outer * dx,
        cy + outer * dy,
        "#91c4db33",
      );
    }
    line(0, cy, w, cy, "#8abed08c");
    line(cx, 0, cx, h, "#8abed08c");
    if (cx > 26 && cx < w - 26) ctx.fillText("+Y", cx, 18);
    if (cy > 20 && cy < h - 20) ctx.fillText("+X", w - 18, cy - 8);
    if (cx > 50 && cx < w - 50 && cy > 20 && cy < h - 20)
      ctx.fillText("0, 0", cx, cy - 8);
    for (const [index, area] of areas.entries()) {
      const {
        bottomLeft: { x, y },
        sideLength: s,
      } = area;
      ctx.beginPath();
      for (const [dx, dy] of [
        [0, 0],
        [s, 0],
        [s, s],
        [0, s],
      ]) {
        const corner = project({ x: x + dx, y: y + dy });
        ctx.lineTo(px(corner.x), py(corner.y));
      }
      ctx.closePath();
      ctx.fillStyle = index === areas.length - 1 ? "#59ffcf88" : "#44f3dc30";
      ctx.fill();
      ctx.strokeStyle = "#77ffe578";
      ctx.stroke();
    }
    if (hover && cursor) {
      const color = inRing(cursor) ? "#91f2ff99" : "#adc6da66";
      line(0, hover.y, w, hover.y, color);
      line(hover.x, 0, hover.x, h, color);
    }
    ctx.textAlign = "left";
    if (valid) {
      const marker = project(focus);
      const x = px(marker.x),
        y = py(marker.y);
      circle(x, y, 9, "#ffda79", 2);
      circle(x, y, 2, "#ffda79", 3);
      const text = focus.x + ", " + focus.y;
      const width = ctx.measureText(text).width + 16;
      if (x >= 0 && x <= w && y >= 0 && y <= h) {
        const left = Math.max(4, Math.min(w - width - 4, x - width / 2));
        const top = y < 60 ? y + 15 : y - 40;
        ctx.fillStyle = "#07131f";
        ctx.fillRect(left, top, width, 24);
        ctx.fillStyle = "#ffda79";
        ctx.fillText(text, left + 8, top + 16);
      }
    }
  }, [view, size, hover, focus.x, focus.y, areas]);
  const target = project(point);
  return (
    <Chart>
      <canvas
        ref={canvas}
        aria-label="出生区域坐标地图"
        onPointerDown={(e) => {
          stopZoom();
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = {
            x: e.clientX,
            y: e.clientY,
            start: view,
            moved: false,
          };
          warn(false);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d) {
            const dx = e.clientX - d.x,
              dy = e.clientY - d.y;
            if (Math.hypot(dx, dy) > 4) d.moved = true;
            if (d.moved) {
              setHover(undefined);
              setView({
                ...d.start,
                x: d.start.x - dx / scale,
                y: d.start.y + dy / scale,
              });
              return;
            }
          }
          setHover({ x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY });
        }}
        onPointerLeave={() => setHover(undefined)}
        onPointerCancel={() => {
          drag.current = undefined;
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = undefined;
          if (!d || d.moved || disabled) return;
          const hit = unproject(
            displayPoint(e.nativeEvent.offsetX, e.nativeEvent.offsetY),
          );
          warn(!inRing(hit));
          if (inRing(hit)) {
            clicked.current = hit;
            select(hit);
          }
        }}
      />
      {searching && (
        <>
          <div
            className="radar"
            aria-hidden="true"
            style={{ left: px(target.x), top: py(target.y) }}
          />
          <div className="scanning" role="status">
            正在搜索出生星球…
          </div>
        </>
      )}
      {hover && cursor && (
        <span
          className="cursor"
          style={{
            left: hover.x + (hover.x > Math.max(w / 2, w - 190) ? -14 : 14),
            top: hover.y + (hover.y > h - 90 ? -14 : 16),
            transform:
              "translate(" +
              (hover.x > Math.max(w / 2, w - 190) ? "-100%" : "0") +
              "," +
              (hover.y > h - 90 ? "-100%" : "0") +
              ")",
            borderColor: inRing(cursor) ? "#55dcea" : "#59748a",
          }}
        >
          X {cursor.x} · Y {cursor.y}
        </span>
      )}
      <footer>
        <output>{invalid ? "请在青色环内选点" : "滚轮缩放 · 拖动平移"}</output>
        <nav aria-label="地图缩放">
          <GameToolbarButton
            aria-label="缩小"
            disabled={view.zoom <= 1}
            onClick={() => zoom(0.5)}
          >
            −
          </GameToolbarButton>
          <span>{Number(view.zoom.toFixed(1))}×</span>
          <GameToolbarButton
            aria-label="放大"
            disabled={view.zoom >= 512}
            onClick={() => zoom(2)}
          >
            +
          </GameToolbarButton>
          <GameToolbarButton onClick={() => zoom(16 / view.zoom)}>
            定位
          </GameToolbarButton>
          <GameToolbarButton
            onClick={() => {
              stopZoom();
              setView(overview);
            }}
          >
            全图
          </GameToolbarButton>
        </nav>
      </footer>
    </Chart>
  );
}
