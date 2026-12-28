import type { Chunk, RevealedCoords } from "@df/types";
import { expect, it, vi } from "vitest";
import { updatePanelSeen } from "../Utils/usePanelSeen";
import { hasUnseenRevealedPlanet } from "./revealedPlanetAlerts";

it("clears the open panel's items and leaves later arrivals unread", () => {
  const seen = updatePanelSeen(new Set(), ["1", "2"], true, false);
  expect([...seen]).toEqual(["1", "2"]);
  expect(updatePanelSeen(seen, ["1", "3"], false, false)).toBe(seen);
  expect(seen.has("3")).toBe(false);
});

it("forgets an invitation after it is removed so a later invitation can be unread", () => {
  const seen = updatePanelSeen(new Set(["1", "2"]), ["2"], false, true);
  expect([...seen]).toEqual(["2"]);
  expect(updatePanelSeen(seen, ["1", "2"], false, true).has("1")).toBe(false);
});

it("checks unseen revealed planets against the local explored chunk", () => {
  const planet = { hash: "1".repeat(64), x: -1, y: 17 } as RevealedCoords;
  const getChunk = vi.fn<(_: Chunk["chunkFootprint"]) => Chunk | undefined>();
  expect(hasUnseenRevealedPlanet([planet], new Set(), getChunk)).toBe(true);
  expect(getChunk).toHaveBeenCalledWith({
    bottomLeft: { x: -16, y: 16 },
    sideLength: 16,
  });

  getChunk.mockReturnValue({
    planetLocations: [{ hash: planet.hash }],
  } as Chunk);
  expect(hasUnseenRevealedPlanet([planet], new Set(), getChunk)).toBe(false);
  getChunk.mockClear();
  expect(
    hasUnseenRevealedPlanet([planet], new Set([planet.hash]), getChunk),
  ).toBe(false);
  expect(getChunk).not.toHaveBeenCalled();
});
