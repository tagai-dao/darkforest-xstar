// The canvas origin follows the target center in CSS pixels.
const tau = 2 * Math.PI;
const unit = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => 1 - (1 - unit(x)) ** 3;

export function drawKill(
  ctx: CanvasRenderingContext2D,
  time: number,
  radius: number,
  kills: number,
  end: number,
  textOffset: number,
) {
  const t = time - 1.7;
  const fade = unit((end - time) / 0.45);
  const line = (x: number, y: number, u: number, v: number) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.stroke();
  };
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";

  // Four reticle quadrants lock as the salvo converges.
  if (t < 0.35) {
    const lock = radius + 8 + 55 * (1 - ease(time / 1.45));
    ctx.globalAlpha = unit(time * 4) * unit(1 - t / 0.35);
    ctx.strokeStyle = "#ff5935";
    ctx.lineWidth = 2;
    ctx.save();
    ctx.rotate(time * 0.6);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(tau / 4);
      ctx.beginPath();
      ctx.arc(0, 0, lock, -0.46, 0.46);
      ctx.stroke();
      line(lock - 4, 0, lock + 7, 0);
    }
    ctx.restore();
    for (let i = -4; i <= 4; i++) {
      const flight = unit((time - Math.abs(i) * 0.12) / 1.25);
      if (flight === 0 || flight === 1) continue;
      const x = -(radius + 165) * (1 - flight ** 2);
      const y = i * (31 + radius / 6) * (1 - flight);
      ctx.globalAlpha = unit(flight * 5);
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#e43413";
      line(x, y, x - 36, y + i * 5);
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = "#fff2b1";
      line(x, y, x - 18, y + i * 2.5);
    }
  }

  if (t >= 0) {
    const heat = Math.exp(-t * 2.8);
    const bloom = radius + 22 + 65 * ease(t * 3);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, bloom);
    glow.addColorStop(0, "#fffadb");
    glow.addColorStop(0.33, "#ff8c22");
    glow.addColorStop(1, "rgba(253,40,8,0)");
    ctx.globalAlpha = heat;
    ctx.fillStyle = glow;
    ctx.fillRect(-bloom, -bloom, bloom * 2, bloom * 2);
    ctx.fillStyle = "#ffe9b4";
    ctx.beginPath();
    ctx.ellipse(0, 0, (radius + 178) * heat, 6 * heat, -0.08, 0, tau);
    ctx.fill();
    for (let i = 0; i < 2; i++) {
      const wave = unit((t - i * 0.16) / 1.2);
      if (!wave || wave === 1) continue;
      ctx.strokeStyle = i ? "#ff5d28" : "#ffc45b";
      ctx.lineWidth = 4 * (1 - wave);
      ctx.globalAlpha = (1 - wave) ** 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, radius + (117 - i * 28) * ease(wave), 0, tau);
      ctx.stroke();
    }
    // Fixed particle seeds keep the debris trajectories stable across frames.
    for (let i = 0; i < 88; i++) {
      const age = unit((t - (i % 9) * 0.023) / (1.1 + (i % 13) * 0.14));
      if (age === 0 || age === 1) continue;
      const a = i * 2.39996;
      const dist = radius * 0.85 + (52 + ((i * 71) % 127)) * ease(age);
      const tail = dist - 1 - 19 * (1 - age) ** 3;
      const x = Math.cos(a),
        y = Math.sin(a);
      ctx.globalAlpha = (1 - age) * fade;
      ctx.lineWidth = 1 + (i % 3) * 0.7;
      ctx.strokeStyle = ["#ff5625", "#ffc349", "#fff6b5"][i % 3];
      line(tail * x, tail * y, dist * x, dist * y);
    }
  }
  ctx.restore();

  if (t < 0.46) return;
  const age = t - 0.46;
  const label = "KILL ";
  const text = "+ " + (Math.floor(kills) || kills);
  ctx.save();
  ctx.translate(0, -textOffset);
  ctx.font = "italic 900 32px system-ui, sans-serif";
  ctx.textBaseline = "middle";
  const split = ctx.measureText(label).width;
  const width = split + ctx.measureText(text).width;
  const scale = (0.25 + 0.75 * ease(age / 0.85)) * Math.min(1, 380 / width);
  ctx.scale(scale, scale);
  const out = unit((end - time) / 1.6);
  ctx.globalAlpha = out * out * (3 - 2 * out);
  ctx.fillStyle = "#fff5dc";
  ctx.fillText(label, -width / 2, 0);
  ctx.fillStyle = "#ffcf52";
  ctx.fillText(text, split - width / 2, 0);
  ctx.restore();
}
