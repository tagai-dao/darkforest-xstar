// Size the effect in map pixels. Round up to avoid reallocating the canvas
// for every pixel of a zoom gesture. Leave room for trails beyond the limb.
export function fleetGeometry(
  pixels: number,
  support: boolean,
  kill: boolean,
  shortEdge: number,
) {
  if (support) return { radius: Math.max(13, Math.min(37, pixels)), size: 160 };
  const radius = Math.max(26, Math.min(pixels, shortEdge / 2));
  const half = kill ? radius + 212 : 1.76 * radius + 112;
  return { radius, size: Math.ceil(half / 32) * 64 };
}
