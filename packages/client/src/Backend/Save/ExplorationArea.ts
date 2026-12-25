import type { Rectangle } from "@df/types";
import {
  legacyWalletFolderName,
  walletFolderName,
  type GameId,
} from "./GameSave";
import type { MapBounds } from "./SharedMap";

export const areaExploration = "指定区域探索";
export const explorationChunkSize = 32;

export function explorationAreaKey(game: GameId, wallet: string) {
  return "df.exploration.area:" + walletFolderName({ game, wallet });
}

export function readExplorationArea(
  game: GameId,
  wallet: string,
): MapBounds | undefined {
  try {
    const area = JSON.parse(
      localStorage.getItem(explorationAreaKey(game, wallet)) ||
        localStorage.getItem(
          "df.exploration.area:" + legacyWalletFolderName({ game, wallet }),
        ) ||
        "null",
    ) as MapBounds | null;
    if (!area) return;
    const { left, bottom, right, top } = area;
    if (
      [left, bottom, right, top].every(
        (edge) =>
          Number.isSafeInteger(edge) && edge % explorationChunkSize === 0,
      ) &&
      left < right &&
      bottom < top
    )
      return area;
  } catch {
    return;
  }
}

export function* spiralInArea(area: MapBounds): Generator<Rectangle, void> {
  const size = explorationChunkSize;
  const left = area.left / size;
  const right = area.right / size - 1;
  const bottom = area.bottom / size;
  const top = area.top / size - 1;
  const cx = Math.floor((left + right + 1) / 2);
  const cy = Math.floor((bottom + top + 1) / 2);
  const lastRing = Math.max(cx - left, right - cx, cy - bottom, top - cy);
  const chunk = (x: number, y: number) => ({
    bottomLeft: { x: x * size + 0, y: y * size + 0 },
    sideLength: size,
  });

  yield chunk(cx, cy);
  // Clip each side before visiting its chunks, including for long, narrow selections.
  for (let ring = 1; ring <= lastRing; ring++) {
    const west = cx - ring;
    const east = cx + ring;
    const south = cy - ring;
    const north = cy + ring;
    if (north <= top) {
      for (let x = Math.max(left, west + 1); x <= Math.min(east, right); x++)
        yield chunk(x, north);
    }
    if (east <= right) {
      for (let y = Math.min(top, north - 1); y >= Math.max(south, bottom); y--)
        yield chunk(east, y);
    }
    if (south >= bottom) {
      for (let x = Math.min(right, east - 1); x >= Math.max(west, left); x--)
        yield chunk(x, south);
    }
    if (west >= left) {
      for (let y = Math.max(bottom, south + 1); y <= Math.min(north, top); y++)
        yield chunk(west, y);
    }
  }
}
