import { afterEach, expect, it, vi } from "vitest";

import locations from "../../../../../circuits/bls/e2e-locations.json";

afterEach(() => vi.unstubAllGlobals());

it("finds a BLS planet above the old rarity threshold and matches the circuit location", async () => {
  let mine: (event: { data: string }) => void = () => {
    throw new Error("Miner worker did not register");
  };
  const postMessage = vi.fn();
  vi.stubGlobal("self", {
    addEventListener: (_event: string, callback: typeof mine) => {
      mine = callback;
    },
    postMessage,
  });
  await import("./miner.worker");

  const request = {
    chunkFootprint: {
      bottomLeft: { x: locations.home.x, y: locations.home.y },
      sideLength: 1,
    },
    workerIndex: 0,
    totalWorkers: 1,
    planetRarity: 16384,
    jobId: 1,
    useMockHash: false,
    planetHashKey: 20261119,
    spaceTypeKey: 20261120,
    biomebaseKey: 20261121,
    perlinLengthScale: 8192,
    perlinMirrorX: false,
    perlinMirrorY: false,
  };

  mine({ data: JSON.stringify({ ...request, bls: true }) });
  const [minedChunk] = JSON.parse(postMessage.mock.calls[0][0]);
  expect(minedChunk.planetLocations).toMatchObject([
    {
      coords: { x: locations.home.x, y: locations.home.y },
      hash: BigInt(locations.home.hash).toString(16).padStart(64, "0"),
      perlin: locations.home.perlin,
    },
  ]);

  mine({ data: JSON.stringify(request) });
  const [legacyChunk] = JSON.parse(postMessage.mock.calls[1][0]);
  expect(legacyChunk.planetLocations).toEqual([]);
});
