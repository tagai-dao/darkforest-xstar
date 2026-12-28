import { getChunkOfSideLengthContainingPoint } from "@backend/Miner/ChunkUtils";
import type { Chunk, Rectangle, RevealedCoords } from "@df/types";
import { MIN_CHUNK_SIZE } from "../Utils/constants";

export function hasUnseenRevealedPlanet(
  planets: readonly RevealedCoords[],
  seen: ReadonlySet<string>,
  getLocalChunk: (footprint: Rectangle) => Chunk | undefined,
): boolean {
  return planets.some((planet) => {
    if (seen.has(planet.hash)) return false;
    const footprint = getChunkOfSideLengthContainingPoint(
      planet,
      MIN_CHUNK_SIZE,
    );
    const chunk = getLocalChunk(footprint);
    return !chunk?.planetLocations.some(
      (location) => location.hash === planet.hash,
    );
  });
}
