import { locationIdFromHexStr } from "@df/serde";
import { recordToLog } from "@latticexyz/store-sync";
import config from "contracts/mud.config";
import { toHex } from "viem";
import { describe, expect, it } from "vitest";

import { ChainEvents } from "./chainEvents";
import { Director, duration, type Notice } from "./director";

const address = "0x0000000000000000000000000000000000001234";
const player = "0x000000000000000000000000000000000000abcd";
const id = toHex(13n, { size: 32 });
const planet = locationIdFromHexStr(id),
  other = locationIdFromHexStr(toHex(17n, { size: 32 }));
const tx = toHex(11n, { size: 32 }),
  tx2 = toHex(12n, { size: 32 });
const {
  ProspectedPlanet,
  Artifact,
  PlanetFlags,
  ArtifactOwner,
  PlayerScore,
  PlanetMaterial,
  PlayerWithdrawMaterial,
} = config.namespaces.df.tables;
const scan: Notice = { kind: "prospect", planet };
const forge: Notice = { kind: "forge", index: 5, rarity: 2, id: 321, planet };
const land: Notice = { kind: "attack", energy: 20, planet };

describe("cinematic playback", () => {
  it("keeps the first factory and drops concurrent events including delayed results", () => {
    const d = new Director();
    const run = d.offer(scan, true)!;
    expect(d.offer({ ...scan, planet: other }, true)).toBeUndefined();
    expect(d.offer(land, true)).toBeUndefined();
    expect(d.offer({ ...land, kind: "support" }, true)).toBeUndefined();
    expect(
      d.offer(
        { kind: "score", planet, material: 1, amount: 1n, points: 105n },
        true,
      ),
    ).toBeUndefined();
    d.offer(forge, true);
    expect(d.current).toBe(run);
    expect(run.forgeAt).toBeGreaterThan(0);
    expect(run.result).toEqual(forge);
    d.release(run);
    expect(d.offer({ ...forge, planet: other }, true)).toBeUndefined();
    expect(d.current).toBeUndefined();
    expect(d.offer(land, true)).toBeDefined();
  });
  it("can disable scanning and forging independently", () => {
    const d = new Director();
    expect(d.offer(scan, false)).toBeUndefined();
    const run = d.offer(forge, true)!;
    expect(run.result).toMatchObject({ index: 5 });
    d.release(run);
    const scanOnly = d.offer(scan, true)!;
    d.offer(forge, false);
    expect(duration(scanOnly)).toBe(3.5);
    expect(scanOnly.result).toBeUndefined();
    d.release(scanOnly);
    expect(d.offer(land, false)).toBeUndefined();
  });
  it("skipping suppresses the rest of that discovery but a new prospect resets it", () => {
    const d = new Director();
    const a = d.offer(scan, true)!;
    d.skip(a);
    d.release(a);
    expect(d.offer(forge, true)).toBeUndefined();
    const next = d.offer(scan, true)!;
    next.time = 8;
    d.offer(forge, true);
    expect(next.forgeAt).toBe(8);
    expect(duration(next)).toBeGreaterThan(12);
    d.release(a);
    expect(d.current).toBe(next);
  });
  it("releases long waits without inventing rewards and drops events while hidden", () => {
    const d = new Director();
    const a = d.offer(scan, true)!;
    expect(duration(a)).toBe(12);
    expect(a.result).toBeUndefined();
    d.release(a);
    expect(d.offer(land, true, false)).toBeUndefined();
    expect(d.offer(forge, true)).toBeDefined();
  });
});
describe("live MUD cinematic records", () => {
  const prospect = recordToLog({
    address,
    table: ProspectedPlanet,
    record: { id, blockNumber: 4n },
  });
  const art = recordToLog({
    address,
    table: Artifact,
    record: {
      id: 321,
      artifactIndex: 5,
      rarity: 2,
      biome: 1,
      status: 0,
      chargeTick: 0n,
      activateTick: 0n,
      cooldownTick: 0n,
    },
  });
  const owner = recordToLog({
    address,
    table: ArtifactOwner,
    record: { artifact: 321, planet: id },
  });
  const flags = recordToLog({
    address,
    table: PlanetFlags,
    record: { id, flags: 1n },
  });
  const live = (row: ReturnType<typeof recordToLog>, transactionHash = tx) => ({
    ...row,
    transactionHash,
  });
  it("matches the new artifact by id, foundry and transaction without replaying snapshots or old blocks", () => {
    const chain = new ChainEvents(player, 0n, new Map());
    expect(
      chain.read({
        blockNumber: 1n,
        logs: [prospect, { ...live(prospect), removed: true }],
      }),
    ).toEqual([]);
    expect(
      chain.read({
        blockNumber: 2n,
        logs: [live(art), live(owner), live(flags, tx2)],
      }),
    ).toEqual([]);
    expect(
      chain.read({ blockNumber: 3n, logs: [live(owner), live(art)] }),
    ).toEqual([]);
    const block = {
      blockNumber: 4n,
      logs: [
        live(prospect),
        live(art, tx2),
        live(flags, tx2),
        live(owner, tx2),
      ],
    };
    expect(chain.read(block)).toEqual([scan, forge]);
    expect(chain.read(block)).toEqual([]);
  });
  it("uses exact deltas and never pairs the score with a transfer in another transaction", () => {
    const chain = new ChainEvents(player, 125n, new Map([[1, 40n]]));
    const points = (score: bigint) =>
      recordToLog({ address, table: PlayerScore, record: { player, score } });
    const amount = (total: bigint) =>
      recordToLog({
        address,
        table: PlayerWithdrawMaterial,
        record: { player, materialType: 1, amount: total },
      });
    const cargo = recordToLog({
      address,
      table: PlanetMaterial,
      record: { planetId: id, resourceId: 1, amount: 0n },
    });
    expect(
      chain.read({
        blockNumber: 4n,
        logs: [live(points(250n)), live(cargo, tx2), live(amount(60n), tx2)],
      }),
    ).toEqual([]);
    expect(
      chain.read({
        blockNumber: 5n,
        logs: [
          live(points(12600250n)),
          live(cargo),
          live(amount(120060n)),
          live(points(12600355n), tx2),
          live(cargo, tx2),
          live(amount(120061n), tx2),
        ],
      }),
    ).toEqual([
      {
        kind: "score",
        planet,
        material: 1,
        hash: tx,
        amount: 120000n,
        points: 12600000n,
      },
      {
        kind: "score",
        hash: tx2,
        planet,
        material: 1,
        amount: 1n,
        points: 105n,
      },
    ]);
  });

  it("plays silver at the written rift once even when both receipt and logs arrive", () => {
    const chain = new ChainEvents(player, 500n, new Map());
    const { Planet, PlayerWithdrawSilver } = config.namespaces.df.tables;
    const [event] = chain.read({
      blockNumber: 8n,
      logs: [
        live(
          recordToLog({
            address,
            table: PlayerScore,
            record: { player, score: 1500n },
          }),
        ),
        live(
          recordToLog({
            address,
            table: Planet,
            record: {
              id,
              lastUpdateTick: 1n,
              population: 1n,
              silver: 0n,
              upgrades: 0,
              useProps: false,
            },
          }),
        ),
        live(
          recordToLog({
            address,
            table: PlayerWithdrawSilver,
            record: { player, silver: 1200n },
          }),
        ),
      ],
    });
    expect(event).toEqual({
      kind: "score",
      hash: tx,
      planet,
      material: 0,
      amount: 1000n,
      points: 1000n,
    });
    const director = new Director();
    const run = director.offer(event, true)!;
    expect(run).toBeDefined();
    director.release(run);
    expect(director.offer(event, true)).toBeUndefined();
  });
});
