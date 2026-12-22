import type { Chunk, WorldCoords } from "@df/types";

export function drawExploredAreaOutline(
  ctx: CanvasRenderingContext2D,
  chunks: Iterable<Pick<Chunk, "chunkFootprint">>,
  project: (point: WorldCoords) => WorldCoords,
): void {
  const explored = new Path2D();
  for (const {
    chunkFootprint: { bottomLeft, sideLength },
  } of chunks) {
    const lower = project(bottomLeft);
    const upper = project({
      x: bottomLeft.x + sideLength,
      y: bottomLeft.y + sideLength,
    });
    explored.rect(lower.x, upper.y, upper.x - lower.x, lower.y - upper.y);
  }

  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.save();
  ctx.strokeStyle = "rgba(88,242,223,.82)";
  ctx.lineWidth = 3;
  ctx.stroke(explored);
  // Erase the union of the explored chunks, including shared and overlapping edges.
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = "#000";
  ctx.fill(explored);
  ctx.restore();
}
