import { t } from "@frontend/i18n/locale";

const tau = 2 * Math.PI;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => {
  const u = clamp(x);
  return u * u * (3 - 2 * u);
};

// The ascending audio resolves at 2.25s. All movement is clock-based so
// the final pulse lands on the chord even when a frame is skipped.
export function drawBloom(
  ctx: CanvasRenderingContext2D,
  time: number,
  r: number,
  end: number,
  preview = false,
) {
  const peak = 2.25;
  const charge = ease(time / peak);
  const release = clamp((time - peak) / (end - peak));
  const flash = Math.exp(-(((time - peak) / 0.19) ** 2));
  const fade = ease(time / 0.24) * ease((end - time) / 0.56);
  const arc = (radius: number, start = 0, span = tau) => {
    ctx.beginPath();
    ctx.arc(0, 0, radius, start, start + span);
    ctx.stroke();
  };
  const glow = (
    radius: number,
    inner: string,
    middle: string,
    outer: string,
  ) => {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    g.addColorStop(0, inner);
    g.addColorStop(0.68, middle);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.fillRect(-radius, -radius, 2 * radius, 2 * radius);
  };
  ctx.save();
  if (preview) {
    ctx.globalAlpha = fade;
    glow(r, "#226879", "#163b54", "#08122c");
  }
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  ctx.globalAlpha = fade * (0.28 + 0.48 * charge);
  glow(r * 1.48, "#032c2311", "#08c688bb", "#26ffd400");
  // Inward spiral filaments, with depth given by two tilted orbital planes.
  const reach = 0.58 * r + 49;
  for (let i = 0; i < 54; i++) {
    const u = (time * 0.83 + i * 0.618034) % 1;
    const head = (1 - u) ** 1.4;
    const a = i * 2.4 + time * (i % 2 ? 1 : -1) * 0.65;
    const drift = i % 2 ? 1 : -1;
    ctx.globalAlpha =
      fade *
      (1 - ease((time - 1.98) / 0.32)) *
      Math.sin(u * Math.PI) *
      (0.4 + 0.55 * charge);
    ctx.strokeStyle = i % 4 ? "#35ffc2" : "#c1ff76";
    ctx.lineWidth = 0.85 + (i % 3) * 0.45;
    ctx.beginPath();
    for (let j = 5; j >= 0; j--) {
      const rad = r * 0.88 + reach * Math.min(1, head + j * 0.018);
      const theta = a + drift * (u - j * 0.026);
      ctx.lineTo(
        rad * Math.cos(theta),
        rad * Math.sin(theta) * (0.8 + 0.1 * (i % 3)),
      );
    }
    ctx.stroke();
    ctx.fillStyle = "#dbffdd";
    ctx.beginPath();
    ctx.arc(
      (r * 0.88 + reach * head) * Math.cos(a + drift * u),
      (r * 0.88 + reach * head) *
        Math.sin(a + drift * u) *
        (0.8 + 0.1 * (i % 3)),
      1.55,
      0,
      tau,
    );
    ctx.fill();
  }
  // Two layers of luminous petals open as the charge builds.
  const spread = 0.1 + charge * 0.78 + release * 0.55;
  ctx.save();
  ctx.rotate(time * 0.42);
  for (let i = 0; i < 12; i++) {
    ctx.rotate(tau / 12);
    const inner = r * 0.77,
      tip = r + (r * 0.44 + 32) * spread * (i % 2 ? 0.78 : 1);
    const w = (r * 0.29 + 6) * spread;
    ctx.beginPath();
    ctx.moveTo(inner, 0);
    ctx.bezierCurveTo(r, -w, tip * 0.88, -w * 0.43, tip, 0);
    ctx.bezierCurveTo(tip * 0.88, w * 0.43, r, w, inner, 0);
    ctx.globalAlpha = fade * (0.25 + 0.5 * charge) * (1 - ease(release * 1.85));
    ctx.fillStyle = i % 2 ? "#16e9aa42" : "#8bff761f";
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = i % 2 ? "#56ffba" : "#bcff85";
    ctx.stroke();
  }
  ctx.restore();
  // A partial outer arc fills clockwise. The planet itself stays visible.
  ctx.globalAlpha = fade;
  ctx.lineWidth = Math.min(5, 2.7 + r / 80);
  ctx.strokeStyle = "#176869";
  arc(r + 6);
  ctx.shadowColor = "#20ffb9";
  ctx.shadowBlur = 9;
  ctx.strokeStyle = "#83ffcd";
  arc(r + 6, -Math.PI / 2, tau * charge);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = flash * 0.88;
  glow(r * 1.34, "#f2ffda", "#6affb1", "#00eb9600");
  for (let i = 0; i < 2; i++) {
    const u = clamp((time - peak - i * 0.16) / 0.94);
    ctx.globalAlpha = fade * (1 - u) * Math.min(1, u * 14);
    ctx.lineWidth = 3.4 - 2 * u;
    ctx.strokeStyle = i ? "#6effe1" : "#d1ff95";
    arc(r + 6 + (r * 0.52 + 46) * (1 - (1 - u) ** 3));
  }
  if (time > peak) {
    ctx.globalAlpha = fade * ease((time - peak) / 0.13);
    ctx.font = "bold " + Math.min(26, 17 + r * 0.07) + "px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.globalCompositeOperation = "source-over";
    const y = -r - 24 - release * 17;
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#06242b";
    ctx.strokeText(t("能量已满"), 0, y);
    ctx.fillStyle = "#beffb3";
    ctx.fillText(t("能量已满"), 0, y);
  }
  ctx.restore();
}
