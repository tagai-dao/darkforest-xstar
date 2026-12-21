import type { CanvasCoords } from "@df/types";

// Orbit phase uses the animation clock; only the actual game clock advances
// the gold progress arc. This also works after restoring a mid-charge save.
export function drawChargingCannon(
  c: CanvasRenderingContext2D,
  center: CanvasCoords,
  pixels: number,
  time: number,
  progress: number,
  lowCost: boolean,
) {
  const r = Math.max(11, pixels),
    gap = Math.min(16, 4 + r * 0.15);
  const ring = r + gap,
    reach = ring + Math.min(68, 18 + r * 0.58);
  const tau = Math.PI * 2,
    pulse = 0.5 + 0.5 * Math.sin(5 * time);
  c.save();
  c.translate(center.x, center.y);
  c.lineCap = "round";
  c.strokeStyle = "#422810";
  c.lineWidth = 4;
  c.beginPath();
  c.arc(0, 0, ring, 0, tau);
  c.stroke();
  c.globalCompositeOperation = "lighter";
  c.strokeStyle = "#ffd767";
  c.lineWidth = 3;
  c.beginPath();
  c.arc(0, 0, ring, -Math.PI / 2, progress * tau - Math.PI / 2);
  c.stroke();
  for (let i = 0; i < 6; i++) {
    const angle = time * 1.14 + (i * tau) / 6;
    c.lineWidth = 1.6;
    c.strokeStyle = i % 2 ? "#ff9522" : "#fff1ad";
    c.globalAlpha = 0.8;
    c.beginPath();
    c.arc(0, 0, ring + gap * 0.65, angle, angle + 0.56);
    c.stroke();
  }
  const count = lowCost ? 8 : Math.min(48, Math.floor(15 + r * 0.38));
  for (let i = 0; i < count; i++) {
    const u = (i * 0.618034 + time * (0.63 + (i % 5) * 0.08)) % 1;
    const a = i * 2.4 + time * 0.44 + u * 0.26;
    const d = reach * (1 - u) + r * 0.14 * u;
    c.globalAlpha = Math.sin(u * Math.PI) * 0.9;
    c.lineWidth = 1.2 + progress;
    c.strokeStyle = i % 3 ? "#ff972c" : "#fff7bd";
    c.beginPath();
    c.moveTo(d * Math.cos(a), d * Math.sin(a));
    c.lineTo((d + gap) * Math.cos(a - 0.04), (d + gap) * Math.sin(a - 0.04));
    c.stroke();
  }
  const size = (0.25 * r + 7) * (1 + 0.38 * pulse + 0.55 * progress);
  c.globalAlpha = 0.62 + 0.33 * pulse;
  const glow = c.createRadialGradient(0, 0, 0, 0, 0, size);
  glow.addColorStop(0, "#fffcd9");
  glow.addColorStop(0.35, "#ffaf32aa");
  glow.addColorStop(1, "#ff7f0000");
  c.fillStyle = glow;
  c.fillRect(-size, -size, 2 * size, 2 * size);
  c.restore();
}
