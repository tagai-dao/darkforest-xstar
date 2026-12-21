import { t } from "@frontend/i18n/locale";
import type { CanvasCoords } from "@df/types";
import type { BombKind } from "./director";

type Brush = CanvasRenderingContext2D;
const tau = 2 * Math.PI;
const unit = (x: number) => Math.max(0, Math.min(x, 1));
const smooth = (x: number) => {
  const y = unit(x);
  return y * y * (3 - 2 * y);
};
const out = (x: number) => 1 - (1 - unit(x)) ** 3;
const pink = "#ff238b",
  ice = "#ffe6fa";
const seeds = Array.from({ length: 102 }, (_, i) => {
  const x = Math.sin(141.3 * i + 7) * 43123;
  return x - Math.floor(x);
});
function glow(
  c: Brush,
  x: number,
  y: number,
  r: number,
  color: string,
  alpha: number,
) {
  if (r <= 0 || alpha <= 0) return;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(0.3, color + "88");
  g.addColorStop(1, color + "00");
  c.globalAlpha = unit(alpha);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function ring(
  c: Brush,
  r: number,
  color: string,
  alpha: number,
  width = 2,
  start = 0,
  span = tau,
) {
  c.globalAlpha = unit(alpha);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.arc(0, 0, r, start, start + span);
  c.stroke();
}
// The map owns the continuous visual; the one-shot overlay owns the
// introductory cue. Use bounded angular speeds even on long, slow rounds.
export function drawChargingBomb(
  c: Brush,
  center: CanvasCoords,
  pixels: number,
  time: number,
  p: number,
  lowCost: boolean,
  fade = 1,
) {
  c.save();
  c.translate(center.x, center.y);
  c.globalCompositeOperation = "lighter";
  c.lineCap = "round";
  const r = Math.max(11, pixels),
    gap = Math.min(10, r * 0.2 + 2);
  const s = r + Math.min(88, r * 0.5 + 26);
  const pulse = 0.5 + 0.5 * Math.sin(5 * time);
  const core = (9 + r * 0.26) * (0.32 + 0.68 * p);
  // Three inclined orbits. Draw the far arcs behind the plasma core.
  const orbit = (back: boolean) => {
    for (let i = 0; i < 3; i++) {
      const size = (r + gap * 1.6) * (1.08 - 0.36 * p) + gap * 0.65 * i;
      const a = (i * tau) / 3 + time * 0.58;
      const tilt = 0.34 + 0.18 * Math.cos(time * 2 + i);
      c.save();
      c.rotate(a);
      c.globalAlpha = fade * (back ? 0.28 : 0.86);
      c.strokeStyle = i === 1 ? "#ffa5ef" : pink;
      c.lineWidth = 1.2 + p;
      c.beginPath();
      c.ellipse(
        0,
        0,
        size,
        size * tilt,
        0,
        back ? Math.PI : 0,
        back ? tau : Math.PI,
      );
      c.stroke();
      const phase = time * 3.5 + (i * tau) / 3;
      if (Math.sin(phase) < 0 === back) {
        const x = Math.cos(phase) * size,
          y = Math.sin(phase) * size * tilt;
        if (!lowCost) glow(c, x, y, Math.min(17, r * 0.5), pink, fade);
        glow(c, x, y, 6, ice, fade);
      }
      c.restore();
    }
  };
  orbit(true);
  const count = lowCost ? 9 : Math.min(55, Math.floor(14 + r * 0.64));
  for (let i = 0; i < count; i++) {
    const v = (seeds[i] + time * (0.55 + 0.23 * seeds[i + 3])) % 1;
    const a = i * 2.4 + v * 0.96 + time * 0.4;
    const d = core + (s - core) * (1 - v) ** 1.6;
    c.globalAlpha = fade * Math.sin(Math.PI * v) * (0.65 + 0.35 * p);
    c.lineWidth = 1 + seeds[i];
    c.strokeStyle = i % 3 ? pink : ice;
    c.beginPath();
    c.moveTo(d * Math.cos(a), d * Math.sin(a));
    c.lineTo((d + 9) * Math.cos(a - 0.09), (d + 9) * Math.sin(a - 0.09));
    c.stroke();
  }
  glow(c, 0, 0, core * 3.6, pink, fade * (0.65 + 0.3 * pulse));
  glow(c, 0, 0, core * 1.5, ice, fade);
  ring(c, core, "#ff88d4", fade, 1.7);
  orbit(false);
  ring(c, r + gap, "#6e2151", fade * 0.72, 3);
  ring(c, r + gap, "#ff87cc", fade, 3, -Math.PI / 2, tau * p);
  const tip = tau * p - Math.PI / 2;
  glow(c, (r + gap) * Math.cos(tip), (r + gap) * Math.sin(tip), 6, ice, fade);
  c.restore();
}
function launch(
  c: Brush,
  r: number,
  s: number,
  time: number,
  fade: number,
  angle: number,
  preview: boolean,
) {
  const u = out((time - 0.22) / 1.18);
  c.save();
  c.rotate(angle);
  const x = r * 0.45 + (s - r * 0.45) * u;
  const flash = Math.exp(-(((time - 0.32) / 0.19) ** 2));
  glow(c, r * 0.45, 0, r + 54, pink, fade * (0.5 + flash));
  ring(c, r * (0.63 + 0.72 * u), pink, fade * (1 - u), 4);
  for (let i = 0; i < 32; i++) {
    const a = (seeds[i] - 0.5) * 1.25;
    const d = (0.3 * r + 55) * u * (0.5 + seeds[i + 9]);
    c.globalAlpha = fade * (1 - u);
    c.strokeStyle = i % 3 ? pink : ice;
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(0.45 * r - d * Math.cos(a), d * Math.sin(a));
    c.lineTo(0.45 * r - (d + 11) * Math.cos(a), (d + 11) * Math.sin(a));
    c.stroke();
  }
  // The live projectile is positioned by PinkZoneRenderer using chain ticks.
  if (!preview) {
    c.restore();
    return;
  }
  const tail = Math.min(x + 12, 48 + 0.85 * r);
  const g = c.createLinearGradient(x - tail, 0, x, 0);
  g.addColorStop(0, "#aa007700");
  g.addColorStop(0.7, "#ff2799");
  g.addColorStop(1, ice);
  c.globalAlpha = fade;
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(x - tail, 0);
  c.lineTo(x, -9);
  c.lineTo(x, 9);
  c.fill();
  glow(c, x, 0, 38, pink, fade);
  glow(c, x, 0, 14, ice, fade);
  c.translate(x, 0);
  ring(c, 10, ice, fade);
  c.restore();
}
function arrival(c: Brush, r: number, time: number, fade: number) {
  const lock = out(time / 0.58);
  for (let i = 0; i < 4; i++) {
    c.save();
    c.rotate((i * tau) / 4);
    const d = r + 12 + (1 - lock) * 49;
    ring(c, d, pink, fade, 3, -0.46, 0.92);
    c.fillStyle = ice;
    c.beginPath();
    c.moveTo(d - 10, 0);
    c.lineTo(d + 5, 5);
    c.lineTo(d + 5, -5);
    c.fill();
    c.restore();
  }
  const pulse = (time * 1.7) % 1;
  ring(c, r + 19 + pulse * 43, "#ff61c8", fade * (1 - pulse), 2);
  glow(c, 0, 0, r + 23, pink, fade * 0.45);
}
function destroy(c: Brush, r: number, s: number, time: number, fade: number) {
  const hit = time - 0.43,
    u = unit(hit / 2.7);
  const wave = out(hit / 1.3),
    flash = Math.exp(-((hit / 0.175) ** 2));
  // Fracture lines converge just before the pressure front escapes.
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4;
    c.globalAlpha = fade * (1 - smooth(hit / 0.42));
    c.strokeStyle = i % 2 ? ice : pink;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, 0);
    for (let j = 1; j <= 7; j++) {
      const b = a + (seeds[i * 7 + j] - 0.5) * 0.32,
        d = ((r * j) / 7) * smooth(time / 0.34);
      c.lineTo(d * Math.cos(b), d * Math.sin(b));
    }
    c.stroke();
  }
  if (hit < 0) {
    ring(c, r + 46 * (1 - smooth(time / 0.43)), pink, fade, 3);
    return;
  }
  glow(c, 0, 0, s * 0.94, pink, fade * (1 - u));
  glow(c, 0, 0, r * 1.3 + 24, ice, flash);
  c.save();
  c.scale(1, 0.105);
  glow(c, 0, 0, s + 15, ice, 1 - wave);
  c.restore();
  for (let i = 0; i < 3; i++) {
    const front = out((hit - i * 0.105) / 1.72);
    ring(
      c,
      9 + (s - 10) * front,
      i === 0 ? ice : pink,
      fade * (1 - front) * Math.min(1, front * 9),
      5 - 3 * front,
    );
  }
  for (let i = 0; i < 84; i++) {
    const a = i * 2.4,
      z = seeds[i + 2],
      travel = out(hit / (1.6 + z * 1.9));
    const d =
      (r * 0.55 * seeds[i] + (s - 0.55 * r) * travel) * (0.45 + z * 0.55);
    const x = Math.cos(a) * d,
      y = Math.sin(a) * d + u * u * 15;
    const size = (1 + z * 5) * (1 - u * 0.7);
    c.save();
    c.translate(x, y);
    c.rotate(a + hit * (seeds[i + 1] - 0.5) * 9);
    c.globalAlpha = fade * (1 - u * u);
    c.fillStyle = i % 5 === 0 ? "#ffbe76" : i % 3 ? pink : ice;
    c.beginPath();
    c.moveTo(size, 0);
    c.lineTo(-size, size * 0.55);
    c.lineTo(-size * 0.66, -size * 0.3);
    c.fill();
    c.restore();
  }
}
export function drawPinkBomb(
  c: Brush,
  kind: BombKind,
  time: number,
  r: number,
  end: number,
  heading = -0.45,
  preview = false,
) {
  const fade = smooth(time / 0.14) * smooth((end - time) / 0.38),
    s = r * 1.48 + 58;
  c.save();
  c.lineCap = "round";
  if (preview) {
    c.globalAlpha =
      fade * (kind === "bombDestroy" ? 1 - out((time - 0.43) / 0.6) : 1);
    const planet = c.createRadialGradient(-0.36 * r, -0.43 * r, 0, 0, 0, r);
    planet.addColorStop(0, "#cf85ab");
    planet.addColorStop(0.55, "#67225d");
    planet.addColorStop(0.92, "#1c0d35");
    planet.addColorStop(1, "#dc428d");
    c.fillStyle = planet;
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    c.fill();
  }
  c.globalCompositeOperation = "lighter";
  if (kind === "bombCharge" && preview)
    drawChargingBomb(
      c,
      { x: 0, y: 0 },
      r,
      time,
      smooth(time / 2.38),
      false,
      fade,
    );
  if (kind === "bombLaunch") launch(c, r, s, time, fade, heading, preview);
  if (kind === "bombArrival") arrival(c, r, time, fade);
  if (kind === "bombDestroy") destroy(c, r, s, time, fade);
  const title =
    kind === "bombCharge"
      ? t("炸弹充能中")
      : kind === "bombLaunch"
        ? t("炸弹发射")
        : kind === "bombArrival"
          ? t("已抵达")
          : t("星球已摧毁");
  c.globalCompositeOperation = "source-over";
  c.globalAlpha =
    fade * (kind === "bombDestroy" ? smooth((time - 0.55) / 0.36) : 1);
  c.font = "bold " + Math.min(24, 15 + r * 0.055) + "px system-ui";
  c.textAlign = "center";
  const y = -r - 38 - smooth(time / end) * 10;
  c.lineWidth = 4;
  c.strokeStyle = "#230723";
  c.strokeText(title, 0, y);
  c.fillStyle = ice;
  c.shadowColor = pink;
  c.shadowBlur = 10;
  c.fillText(title, 0, y);
  c.restore();
}
