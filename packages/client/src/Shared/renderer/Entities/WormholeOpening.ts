import type { ArtifactId, CanvasCoords, Link } from "@df/types";

export const OPEN_SECONDS = 3.1;
const travelStart = 0.32;
const contact = 2.22;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const tau = 2 * Math.PI;

export function openingProgress(seconds: number) {
  const t = clamp((seconds - travelStart) / (contact - travelStart));
  return t * t * (3 - 2 * t);
}

// Track confirmed links independently of visibility, so returning to a sector
// or changing zoom never triggers a second opening.
export class WormholeOpenings {
  private frame = 0;
  private links = new Map<
    ArtifactId,
    { from: string; to: string; tick?: number; start?: number; seen: number }
  >();
  begin() {
    this.frame++;
  }
  observe(
    link: Link,
    tick: number | undefined,
    now: number,
    enabled: () => boolean,
  ) {
    const { from, to, artifactId } = link;
    let state = this.links.get(artifactId);
    if (
      !state ||
      state.from !== from ||
      state.to !== to ||
      (tick !== undefined && state.tick !== undefined && tick !== state.tick)
    ) {
      state = {
        from,
        to,
        tick,
        start: this.frame > 1 && enabled() ? now : undefined,
        seen: this.frame,
      };
      this.links.set(artifactId, state);
    }
    state.seen = this.frame;
    state.tick ??= tick;
    if (state.start === undefined) return;
    const seconds = Math.max(0, (now - state.start) / 1000);
    if (seconds < OPEN_SECONDS) return seconds;
    state.start = undefined;
  }
  end() {
    for (const [id, state] of this.links)
      if (state.seen !== this.frame) this.links.delete(id);
  }
}

function gate(
  c: CanvasRenderingContext2D,
  point: CanvasCoords,
  r: number,
  age: number,
  sign: number,
) {
  if (age < 0 || age > 1.1) return;
  const alpha = Math.sin((Math.PI * age) / 1.1);
  c.save();
  c.translate(point.x, point.y);
  c.globalCompositeOperation = "lighter";
  const orbit = Math.max(12, r) + 6;
  c.shadowBlur = 8;
  c.shadowColor = "#7f57ff";
  for (let j = 0; j < 3; j++) {
    c.rotate(sign * age * (1.6 + j * 0.7));
    c.lineWidth = j === 0 ? 2.6 : 1.6;
    c.strokeStyle = ["#98ecff", "#af83ff", "#ffadff"][j];
    c.globalAlpha = alpha * (1 - j * 0.12);
    for (let i = 0; i < 4; i++) {
      const a = (i * tau) / 4;
      c.beginPath();
      c.arc(0, 0, orbit + j * 5 + 4 * Math.sin(age * 4), a, a + 1.15);
      c.stroke();
    }
  }
  c.globalAlpha = alpha * (1 - age / 1.1);
  c.strokeStyle = "#b3eaff";
  c.lineWidth = 1.8;
  c.beginPath();
  c.arc(0, 0, orbit + age * 47, 0, tau);
  c.stroke();
  c.restore();
}

export function drawOpening(
  c: CanvasRenderingContext2D,
  a: CanvasCoords,
  b: CanvasCoords,
  ra: number,
  rb: number,
  seconds: number,
) {
  gate(c, a, ra, seconds, 1);
  gate(c, b, rb, seconds - contact + 0.22, -1);
  const u = openingProgress(seconds);
  const alpha =
    clamp((seconds - 0.12) / 0.25) * clamp((contact + 0.23 - seconds) / 0.3);
  if (!alpha) return;
  // Follow the centre of the shader's original curved ribbon in screen space.
  const dx = b.x - a.x,
    dy = b.y - a.y,
    length = Math.hypot(dx, dy);
  if (length < 2) return;
  const bend = Math.min(64, length * 0.096);
  const lift = 4 * u * (1 - u) * bend;
  c.save();
  c.translate(
    a.x + dx * u + (dy / length) * lift,
    a.y + dy * u - (dx / length) * lift,
  );
  c.rotate(Math.atan2(dy, dx) - Math.atan((4 * (1 - 2 * u) * bend) / length));
  c.globalCompositeOperation = "lighter";
  c.globalAlpha = alpha;
  const size = Math.min(28, 9 + length * 0.04);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, size);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.16, "#d8fbff");
  g.addColorStop(0.45, "#8861ffae");
  g.addColorStop(1, "#793cff00");
  c.fillStyle = g;
  c.fillRect(-size, -size, 2 * size, 2 * size);
  for (let i = 0; i < 3; i++) {
    const phase = (seconds * 2 + i / 3) % 1;
    c.globalAlpha = alpha * (1 - phase);
    c.strokeStyle = i === 0 ? "#8df7ff" : "#efd0ff";
    c.lineWidth = 1.8;
    c.beginPath();
    c.ellipse(
      -phase * 15,
      0,
      3 + phase * 4,
      8 + phase * size * 0.72,
      0,
      0,
      tau,
    );
    c.stroke();
  }
  c.restore();
}
