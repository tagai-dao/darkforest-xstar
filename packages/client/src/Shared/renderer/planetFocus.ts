import type { CanvasCoords, RGBAVec } from "@df/types";

export type FocusArea = CanvasCoords & { radius: number; rows: number };
export type FocusLabel = CanvasCoords & {
  text: string;
  color: RGBAVec;
  hover: boolean;
};

// Keep nearby planet bodies visible, but reserve the focused planet and its
// two label columns. Test label positions, not just neighboring planet centers.
export function obscuresFocus(
  area: FocusArea,
  x: number,
  y: number,
  width: number,
) {
  const dx = Math.abs(area.x - x) - width / 2;
  const dy = y - area.y;
  const edge = area.radius + 10;
  return (
    (dx <= edge && Math.abs(dy) <= edge + 8) ||
    (dx <= 50 && dy >= -edge - 22 * area.rows && dy <= edge + 44)
  );
}

export function drawBrackets(
  ctx: CanvasRenderingContext2D,
  center: CanvasCoords,
  pixels: number,
  selected: boolean,
) {
  const radius = Math.max(13, Math.round(pixels * 1.2));
  const arm = Math.min(36, Math.max(7, Math.round(radius * 0.34)));
  const ink = selected ? "#55ffe1" : "#bceaff";
  ctx.save();
  ctx.translate(Math.round(center.x), Math.round(center.y));
  ctx.beginPath();
  for (const x of [-1, 1])
    for (const y of [-1, 1]) {
      ctx.moveTo(x * (radius - arm), y * radius);
      ctx.lineTo(x * radius, y * radius);
      ctx.lineTo(x * radius, y * (radius - arm));
    }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#040b1e";
  ctx.lineWidth = selected ? 6 : 5;
  ctx.stroke();
  ctx.strokeStyle = ink;
  ctx.shadowColor = ink;
  ctx.shadowBlur = 6;
  ctx.lineWidth = selected ? 3.5 : 3;
  ctx.stroke();
  ctx.restore();
}

export function drawFocusedValues(
  ctx: CanvasRenderingContext2D,
  labels: FocusLabel[],
) {
  if (!labels.length) return;
  ctx.save();
  ctx.font = "bold 17px ui-monospace, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#040818";
  const placed: Array<CanvasCoords & { half: number }> = [];
  // Prefer the hovered label if the same screen space is needed by both.
  labels.sort((a, b) => Number(b.hover) - Number(a.hover));
  for (const { text, x, y, color } of labels) {
    const half = ctx.measureText(text).width / 2 + 4;
    if (
      placed.some(
        (p) => Math.abs(p.x - x) < p.half + half && Math.abs(p.y - y) < 19,
      )
    )
      continue;
    placed.push({ x, y, half });
    const [r, g, b] = color;
    const lift = Math.max(0.12, 0.62 - (r * 0.3 + g * 0.6 + b * 0.1) / 450);
    const brighten = (v: number) => Math.round(v + (255 - v) * lift);
    ctx.fillStyle = `rgb(${brighten(r)},${brighten(g)},${brighten(b)})`;
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
  }
  ctx.restore();
}
