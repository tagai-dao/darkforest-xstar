import { createWorld, type Entity, setComponent } from "@latticexyz/recs";
import { encodeEntity, registerComponents } from "@latticexyz/store-sync/recs";
import type { ClientComponents } from "@mud/createClientComponents";
import mudConfig from "contracts/mud.config";
import { type PublicClient, toHex, zeroAddress } from "viem";
import { bsc } from "viem/chains";
import { expect, it, vi } from "vitest";

import { claimableArtifacts, settlementPositions } from "./settledArtifacts";

const player = toHex(17, { size: 20 });
const other = toHex(18, { size: 20 });
const world = toHex(19, { size: 20 });
const owned = toHex(21, { size: 32 });
const target = toHex(22, { size: 32 });
const remote = toHex(23, { size: 32 });

it("discovers frozen assets from synchronized tables without a save, including inbound ships and final captures", () => {
  const raw = {
    __staticData: undefined,
    __encodedLengths: undefined,
    __dynamicData: undefined,
  };
  const state = createWorld();
  try {
    const components = registerComponents({ world: state, config: mudConfig });
    const { PlanetOwner, ArtifactOwner, ArtifactExit, PendingMove, Move } =
      components;
    setComponent(PlanetOwner, owned as Entity, { ...raw, value: player });
    setComponent(PlanetOwner, target as Entity, { ...raw, value: other });
    const place = (artifact: number, planet: typeof owned) =>
      setComponent(
        ArtifactOwner,
        encodeEntity(ArtifactOwner.metadata.keySchema, { artifact }),
        { ...raw, planet },
      );
    place(1, owned);
    place(2, target);
    place(3, remote);
    place(4, owned);
    setComponent(
      ArtifactExit,
      encodeEntity(ArtifactExit.metadata.keySchema, { artifact: 4 }),
      { ...raw, recipient: player },
    );
    const flight = (
      to: typeof owned,
      index: number,
      captain: typeof player,
      artifact: bigint,
    ) =>
      setComponent(Move, encodeEntity(Move.metadata.keySchema, { to, index }), {
        ...raw,
        id: BigInt(index + 1),
        from: remote,
        captain,
        departureTick: 1n,
        arrivalTick: 2n,
        population: 1000n,
        silver: 0n,
        artifact,
      });
    // Only the active slots count. An old row from a recall at index 0 is stale.
    setComponent(PendingMove, target as Entity, {
      ...raw,
      head: 0,
      number: 1,
      indexes: 2n << 232n,
    });
    flight(target, 0, player, 99n);
    flight(target, 2, player, 17n);
    setComponent(PendingMove, owned as Entity, {
      ...raw,
      head: 29,
      number: 1,
      indexes: 4n,
    });
    flight(owned, 4, other, 18n);
    const positions = settlementPositions(
      components as unknown as ClientComponents,
      player,
    );
    expect(
      positions.sort((a, b) => Number(a.artifactId - b.artifactId)),
    ).toEqual([
      { planetHash: 21n, artifactId: 1n },
      { planetHash: 22n, artifactId: 2n },
      { planetHash: 22n, artifactId: 17n },
      { planetHash: 21n, artifactId: 18n },
    ]);
  } finally {
    state.dispose();
  }
});

it("uses the final on-chain owner and rejects an incomplete response", async () => {
  const positions = [1n, 2n, 3n].map((artifactId) => ({
    planetHash: 21n,
    artifactId,
  }));
  const multicall = vi
    .fn()
    .mockResolvedValueOnce([zeroAddress, player, other])
    .mockResolvedValueOnce([player]);
  const client = {
    chain: bsc,
    getBlockNumber: async () => 139676995n,
    multicall,
  } as unknown as PublicClient;
  expect(await claimableArtifacts(client, world, player, positions)).toEqual([
    positions[1],
  ]);
  expect(multicall).toHaveBeenCalledExactlyOnceWith({
    blockNumber: 139676995n,
    multicallAddress: bsc.contracts.multicall3.address,
    allowFailure: false,
    batchSize: 0,
    contracts: positions.map(({ planetHash, artifactId }) =>
      expect.objectContaining({
        address: world,
        functionName: "df__finalArtifactOwner",
        args: [planetHash, artifactId],
      }),
    ),
  });
  await expect(
    claimableArtifacts(client, world, player, positions),
  ).rejects.toThrow("Incomplete");
});
