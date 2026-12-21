import type { CanvasCoords, RGBAVec, WorldCoords } from "@df/types";
import type { Renderer } from "./Renderer";
import { EngineUtils } from "./EngineUtils";
import { t } from "@frontend/i18n/locale";

// Project the real trajectory to a dedicated canvas pass. The launch path
// stays straight for hit testing; the two rotating strands encode direction.
export function cannonRoute(
  renderer: Renderer,
  from: WorldCoords,
  to: WorldCoords,
  color: RGBAVec,
  emphasis: number,
  mode: "aim" | "flight" | "wake" = "flight",
  opacity = 1,
) {
  const view = renderer.getViewport();
  const a = view.worldToCanvasCoords(from),
    b = view.worldToCanvasCoords(to);
  const dx = b.x - a.x,
    dy = b.y - a.y,
    length = Math.hypot(dx, dy);
  if (
    !Number.isFinite(length) ||
    length < 3 ||
    Math.max(a.x, b.x) < -40 ||
    Math.max(a.y, b.y) < -40 ||
    Math.min(a.x, b.x) > view.viewportWidth + 40 ||
    Math.min(a.y, b.y) > view.viewportHeight + 40
  )
    return;
  const c = renderer.overlay2dRenderer.ctx;
  const time = EngineUtils.getNow();
  const lowCost = renderer.context.getIsHighPerfMode();
  const angle = Math.atan2(dy, dx);
  const ux = dx / length,
    uy = dy / length;
  // Clip even when both endpoints are far outside a zoomed-in viewport.
  const mid =
    (view.viewportWidth / 2 - a.x) * ux + (view.viewportHeight / 2 - a.y) * uy;
  const edge = Math.hypot(view.viewportWidth, view.viewportHeight) * 0.5 + 45;
  const start = Math.max(0, mid - edge),
    end = Math.min(length, mid + edge);
  if (end <= start) return;
  renderer.overlay2dRenderer.queueFlight(() => {
    const wave = Math.max(32, Math.min(116, length / 3));
    const radius = Math.min(9 + emphasis * 3, length * 0.12);
    const speed = time * 1.28;
    const alpha = opacity * (mode === "aim" ? 0.7 : 1);
    c.save();
    c.translate(a.x, a.y);
    c.rotate(angle);
    c.lineCap = "round";
    const line = (width: number, stroke: string) => {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(start, 0);
      c.lineTo(end, 0);
      c.stroke();
    };
    c.globalAlpha = alpha;
    line(10, "#ff9b122b");
    line(4, "#422414");
    // Core colour preserves the original friendly / enemy distinction.
    if (mode === "aim") c.setLineDash([8, 7]);
    line(2, "rgb(" + color.slice(0, 3).join(",") + ")");
    c.setLineDash([]);
    c.globalCompositeOperation = "lighter";
    for (const sign of [-1, 1]) {
      c.beginPath();
      for (let x = start; ; x = Math.min(end, x + (lowCost ? 10 : 4))) {
        const phase = (x / wave - speed) * Math.PI * 2;
        const taper = Math.min(1, x / 22, (length - x) / 22);
        c.lineTo(x, sign * radius * Math.sin(phase) * taper);
        if (x >= end) break;
      }
      c.strokeStyle = sign === 1 ? "#ffad28" : "#fff09a";
      c.lineWidth = 1.6 + emphasis;
      c.globalAlpha = alpha * 0.91;
      c.stroke();
    }
    // Accelerator gates and a moving white-hot injection point per span.
    const spacing = wave;
    for (let x = Math.ceil(start / spacing) * spacing; x < end; x += spacing) {
      if (x > 15 && length - x > 15) {
        c.globalAlpha = alpha * 0.95;
        c.strokeStyle = "#ffcd52";
        c.lineWidth = 1.9;
        c.beginPath();
        c.ellipse(x, 0, 4.6, radius + 6, 0, 0, 2 * Math.PI);
        c.stroke();
        c.fillStyle = "#fff9ca";
        c.fillRect(x - 2, -radius - 8, 4, 4);
        c.fillRect(x - 2, radius + 4, 4, 4);
      }
    }
    if (!lowCost)
      for (
        let x = (Math.floor(start / spacing) + (speed % 1)) * spacing;
        x < end;
        x += spacing
      ) {
        if (x < start + 12) continue;
        c.globalAlpha = alpha;
        c.lineWidth = 2.4;
        c.strokeStyle = "#ffedab";
        c.beginPath();
        c.moveTo(x - 10, -5);
        c.lineTo(x, 0);
        c.lineTo(x - 10, 5);
        c.stroke();
      }
    c.restore();
  }, "route");
}

export function cannonBoltRadius(emphasis: boolean) {
  return Math.ceil(21 * (emphasis ? 1.2 : 1));
}

export function cannonBolt(
  c: CanvasRenderingContext2D,
  point: CanvasCoords,
  angle: number,
  traveled: number,
  time: number,
  emphasis: boolean,
  lowCost: boolean,
) {
  const pulse = lowCost ? 0 : Math.sin(time * 12);
  const size = emphasis ? 1.2 : 1;
  c.save();
  c.translate(point.x, point.y);
  c.rotate(angle);
  c.scale(size, size);
  const tail = Math.min(traveled / size, 98 + 8 * pulse);
  if (tail > 10) {
    const plume = c.createLinearGradient(-tail, 0, 0, 0);
    plume.addColorStop(0, "#ff7b0000");
    plume.addColorStop(0.7, "#ff9f16d0");
    plume.addColorStop(1, "#fffac4");
    c.fillStyle = plume;
    c.beginPath();
    c.moveTo(-tail, 0);
    c.lineTo(0, -8);
    c.lineTo(0, 8);
    c.fill();
    c.strokeStyle = plume;
    c.lineWidth = 2;
    for (const dir of [-1, 1]) {
      c.beginPath();
      c.moveTo(-tail * 0.85, dir * 4);
      c.lineTo(-7, dir * 8);
      c.stroke();
    }
  }
  if (!lowCost) {
    c.shadowBlur = 10;
    c.shadowColor = "#ff951a";
  }
  c.fillStyle = "#ffae20";
  c.strokeStyle = "#fff4a1";
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(21, 0);
  c.lineTo(-12, -8);
  c.lineTo(-6, 0);
  c.lineTo(-12, 8);
  c.closePath();
  c.fill();
  c.stroke();
  c.strokeStyle = "#fff";
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(-10, 0);
  c.lineTo(14, 0);
  c.stroke();
  c.lineWidth = 1.7;
  for (const d of [-6, 3]) {
    c.beginPath();
    c.ellipse(d, 0, 4, 12 + pulse, 0, 0, Math.PI * 2);
    c.stroke();
  }
  c.restore();
  return cannonBoltRadius(emphasis);
}

export function cannonLabel(
  c: CanvasRenderingContext2D,
  point: CanvasCoords,
  radius: number,
) {
  c.save();
  c.font = "bold 12px system-ui";
  c.textBaseline = "middle";
  c.textAlign = "left";
  c.lineWidth = 3;
  const label = t("加农炮");
  const x = point.x + radius + 5;
  c.strokeStyle = "#130f1f";
  c.strokeText(label, x, point.y);
  c.fillStyle = "#ffdc79";
  c.fillText(label, x, point.y);
  c.restore();
}
