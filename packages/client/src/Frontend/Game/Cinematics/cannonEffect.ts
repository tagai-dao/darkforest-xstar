import { t } from "@frontend/i18n/locale";
import { drawChargingCannon } from "../../../Shared/renderer/CannonCharge";
import { cannonBolt } from "../../../Shared/renderer/CannonRoute";
import type { CannonKind } from "./director";

const tau = 2 * Math.PI;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const out = (v: number) => 1 - (1 - clamp(v)) ** 3;
type Brush = CanvasRenderingContext2D;

function glow(c: Brush, x: number, r: number, power: number) {
  const g = c.createRadialGradient(x, 0, 0, x, 0, r);
  g.addColorStop(0, "#fffffb");
  g.addColorStop(0.19, "#ffec81");
  g.addColorStop(0.45, "#ff9f1caa");
  g.addColorStop(1, "#ff680000");
  c.globalAlpha = clamp(power);
  c.fillStyle = g;
  c.fillRect(x - r, -r, 2 * r, 2 * r);
}

// Mechanical iris, counter-rotating contacts and a pair of accelerator rails.
// Peak recoil is synced to the cannonFire soundtrack at 0.36 s.
export function drawCannon(
  c: Brush,
  kind: CannonKind,
  time: number,
  r: number,
  end: number,
  angle = -0.38,
  preview = false,
) {
  const firing = kind === "cannonFire",
    loading = kind === "cannonCharge";
  const fade = clamp(time / 0.12) * clamp((end - time) / 0.42);
  const lock = loading ? clamp(time / 2.15) : out(time / 0.42);
  const flash = firing ? Math.exp(-(((time - 0.36) / 0.122) ** 2)) : 0;
  const fire = out((time - 0.33) / 1.08);
  const extent = 1.52 * r + 65;
  c.save();
  if (preview) {
    const sphere = c.createRadialGradient(-r * 0.32, -r * 0.38, 0, 0, 0, r);
    sphere.addColorStop(0, "#7696be");
    sphere.addColorStop(0.7, "#1b2955");
    sphere.addColorStop(0.95, "#101126");
    sphere.addColorStop(1, "#ffb547");
    c.globalAlpha = fade;
    c.fillStyle = sphere;
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    c.fill();
  }
  // Live charging is rendered by the planet layer for the full chain duration.
  // This short overlay only supplies its entry title, audio and settings preview.
  if (loading) {
    if (preview) drawChargingCannon(c, { x: 0, y: 0 }, r, time, lock, false);
  } else {
    c.save();
    c.rotate(angle);
    c.globalCompositeOperation = "lighter";
    for (let n = 0; n < 2; n++) {
      const orbit = r + 9 + n * 11 + (1 - lock) * 24 + flash * 11;
      const count = n ? 8 : 24;
      const phase = (n ? -1 : 1) * (1.2 * lock) + Math.PI / 8;
      for (let i = 0; i < count; i++) {
        const theta = phase + (i * tau) / count;
        c.globalAlpha =
          fade * (i / count <= lock ? 0.9 : 0.25) * (1 - fire * 0.7);
        c.strokeStyle = n ? "#ff972c" : "#ffe688";
        c.lineWidth = n ? 2 : 4;
        c.beginPath();
        c.arc(0, 0, orbit, theta, theta + (tau / count) * (n ? 0.6 : 0.78));
        c.stroke();
      }
    }
    if (!firing) {
      for (let i = 0; i < 6; i++) {
        c.rotate(tau / 6);
        const d = (r + 48) * (1 - lock) + 0.65 * r * lock;
        c.lineWidth = 3;
        c.strokeStyle = "#ffe17d";
        c.globalAlpha = fade;
        c.beginPath();
        c.moveTo(d + 12, -8);
        c.lineTo(d, 0);
        c.lineTo(d + 12, 8);
        c.stroke();
      }
      glow(c, 0, r * 0.55, fade * (0.64 + 0.24 * Math.sin(time * 14)));
    } else {
      const muzzle = r * 0.78 + 8;
      if (preview) {
        c.globalAlpha = fade * 0.85;
        c.strokeStyle = "#ffbe4a";
        c.lineWidth = 1.6;
        for (const y of [-5, 5]) {
          c.beginPath();
          c.moveTo(muzzle, y);
          c.lineTo(extent + 30, y);
          c.stroke();
        }
        c.fillStyle = "#acebff";
        c.fillRect(muzzle, -1, extent + 30 - muzzle, 2);
      }
      for (const side of [-1, 1]) {
        c.save();
        c.translate(-flash * 13, side * 9);
        c.globalAlpha = fade;
        c.strokeStyle = "#ff9722";
        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(-r * 0.46, side * 11);
        c.lineTo(0, 0);
        c.lineTo(muzzle, 0);
        c.stroke();
        c.lineWidth = 1.7;
        c.strokeStyle = "#fff7cb";
        c.stroke();
        for (let i = 0; i < 5; i++)
          c.fillRect((muzzle * (i + 0.5)) / 5, side * 4, 3, side * 6);
        c.restore();
      }
      glow(c, muzzle, 25 + r * 0.25 + flash * 34, fade * (1 - fire));
      if (time > 0.32) {
        const boltX = muzzle + (extent - muzzle) * fire;
        c.globalAlpha = fade * (1 - 0.8 * fire);
        c.lineWidth = 4 + flash * 6;
        c.strokeStyle = "#ffe079";
        c.beginPath();
        c.moveTo(muzzle, 0);
        c.lineTo(boltX, 0);
        c.stroke();
        for (let i = 0; i < 3; i++) {
          const wave = out((time - 0.33 - i * 0.088) / 1.25);
          c.globalAlpha = fade * (1 - wave) * clamp(wave * 18);
          c.strokeStyle = i ? "#ffac44" : "#fff8bd";
          c.lineWidth = 2.8;
          c.beginPath();
          c.ellipse(
            muzzle + wave * 38,
            0,
            4 + wave * 19,
            9 + wave * (0.66 * r + 32),
            0,
            0,
            tau,
          );
          c.stroke();
        }
        for (let i = 0; i < 42; i++) {
          const a = i * 2.4,
            d = (22 + (i % 11) * 4) * fire;
          c.globalAlpha = fade * (1 - fire);
          c.fillStyle = i % 2 ? "#fff8bd" : "#ff9412";
          c.fillRect(muzzle + Math.cos(a) * d, Math.sin(a) * d, 4, 2);
        }
        c.save();
        c.globalAlpha = fade * (1 - clamp((time - 1) / 0.85));
        cannonBolt(c, { x: boltX, y: 0 }, 0, boltX, time, true, false);
        c.restore();
      }
    }
    c.restore();
  }
  c.globalAlpha = fade;
  c.font = "bold " + Math.min(24, 15 + r * 0.05) + "px system-ui";
  c.textAlign = "center";
  const label = loading
    ? t("加农炮充能中")
    : firing
      ? t("加农炮发射")
      : t("加农炮已就绪");
  c.lineWidth = 4;
  c.strokeStyle = "#271408";
  c.strokeText(label, 0, -r - 42);
  c.shadowBlur = 9;
  c.shadowColor = "#ff7e1c";
  c.fillStyle = "#fff4a6";
  c.fillText(label, 0, -r - 42);
  c.restore();
}
