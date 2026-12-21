import { locationIdFromHexStr } from "@df/serde";
import { ArtifactStatus, type LocationId } from "@df/types";
import {
  decodeValueArgs,
  getSchemaTypes,
  getValueSchema,
} from "@latticexyz/protocol-parser/internal";
import { size, zeroHash } from "viem";
import type {
  StorageAdapterBlock,
  StorageAdapterLog,
} from "@latticexyz/store-sync";
import mudConfig from "contracts/mud.config";

import type { Notice, Result } from "./director";

const tables = mudConfig.namespaces.df.tables;
const revealSchema = getSchemaTypes(getValueSchema(tables.RevealedPlanet));
const planetSchema = getSchemaTypes(getValueSchema(tables.Planet));
const artifactSchema = getSchemaTypes(getValueSchema(tables.Artifact));
const ownerSchema = getSchemaTypes(getValueSchema(tables.ArtifactOwner));
const flagsSchema = getSchemaTypes(getValueSchema(tables.PlanetFlags));
const scoreSchema = getSchemaTypes(getValueSchema(tables.PlayerScore));
const withdrawSchema = getSchemaTypes(
  getValueSchema(tables.PlayerWithdrawMaterial),
);

// MUD's single-field setters emit a splice even when replacing the entire
// static value. Partial writes cannot be decoded without the previous record.
const foundryWidths = new Map<string, number>([
  [tables.ProspectedPlanet.tableId, 8], // uint64
  [tables.ArtifactOwner.tableId, 32], // bytes32
  [tables.PlanetFlags.tableId, 32], // uint256
]);

function recordArgs(log: StorageAdapterLog) {
  if (log.eventName === "Store_SetRecord") return log.args;
  if (log.eventName !== "Store_SpliceStaticData") return;
  const { tableId, keyTuple, start, data } = log.args;
  const width = foundryWidths.get(tableId);
  if (!width || start !== 0 || size(data) !== width) return;
  return {
    tableId,
    keyTuple,
    staticData: data,
    encodedLengths: zeroHash,
    dynamicData: "0x" as const,
  };
}

type Transaction = {
  bloomTick?: bigint;
  cannon?: { kind: "cannonCharge" | "cannonArm"; tick: bigint };
  reveal?: LocationId;
  bomb?: { kind: "bombCharge" | "bombLaunch"; id: number; tick: bigint };
  artifacts: Map<string, Result>;
  owners: Map<string, LocationId>;
  explored: Set<LocationId>;
  materials: Map<number, LocationId>;
  points?: bigint;
  beforeScore?: { material: number; amount: bigint }[];
  planet?: LocationId;
};
function transaction(): Transaction {
  return {
    artifacts: new Map(),
    owners: new Map(),
    explored: new Set(),
    materials: new Map(),
  };
}

// The adapter has already applied these writes. Keep the previous cumulative
// values from the local ECS, then walk the ordered live logs, never raw RPC.
export class ChainEvents {
  private lastBlock?: bigint;
  constructor(
    private player: string,
    private score: bigint,
    private withdrawn: Map<number, bigint>,
  ) {}
  read(block: StorageAdapterBlock): Notice[] {
    if (this.lastBlock !== undefined && block.blockNumber <= this.lastBlock)
      return [];
    this.lastBlock = block.blockNumber;
    const events: Notice[] = [];
    let hash: string | undefined;
    let tx = transaction();
    const discover = () => {
      // New withdrawals record each resource before the single score and planet writes.
      if (tx.beforeScore?.length && tx.points && tx.points > 0n && tx.planet) {
        const line = tx.beforeScore[0];
        events.push({
          kind: "score",
          hash,
          planet: tx.planet,
          material: tx.beforeScore.length > 1 ? -1 : line.material,
          amount: line.material === 0 ? tx.points : line.amount,
          points: tx.points,
        });
      }
      for (const [id, result] of tx.artifacts) {
        const planet = tx.owners.get(id);
        if (planet && tx.explored.has(planet))
          events.push({ ...result, planet });
      }
    };
    for (const log of block.logs) {
      if (!log.transactionHash || log.removed) continue;
      const args = recordArgs(log);
      if (!args) continue;
      if (log.transactionHash !== hash) {
        discover();
        tx = transaction();
        hash = log.transactionHash;
      }
      const { tableId, keyTuple } = args;
      const key = keyTuple[0];
      if (!key) continue;
      if (tableId === tables.ProspectedPlanet.tableId) {
        events.push({ kind: "prospect", planet: locationIdFromHexStr(key) });
        continue;
      }
      if (
        ![
          tables.RevealedPlanet.tableId,
          tables.Artifact.tableId,
          tables.ArtifactOwner.tableId,
          tables.PlanetFlags.tableId,
          tables.PlayerScore.tableId,
          tables.PlayerWithdrawSilver.tableId,
          tables.Planet.tableId,
          tables.PlanetMaterial.tableId,
          tables.PlayerWithdrawMaterial.tableId,
        ].some((id) => id === tableId)
      )
        continue;
      if (tableId === tables.RevealedPlanet.tableId) {
        const { revealer } = decodeValueArgs(revealSchema, args);
        tx.reveal =
          revealer.toLowerCase() === this.player.toLowerCase()
            ? locationIdFromHexStr(key)
            : undefined;
      } else if (tableId === tables.Artifact.tableId) {
        const {
          artifactIndex: index,
          rarity,
          status,
          activateTick,
          chargeTick,
        } = decodeValueArgs(artifactSchema, args);
        if (index === 6 && Number(status) !== ArtifactStatus.Default) {
          if (Number(status) === ArtifactStatus.Charging)
            tx.cannon = { kind: "cannonCharge", tick: chargeTick };
          if (Number(status) === ArtifactStatus.Broken)
            tx.cannon = { kind: "cannonArm", tick: activateTick };
          continue;
        }
        // A charge reveals its target; a launch reveals its source. The
        // following Planet record identifies the launcher in both cases.
        if (index === 1 && Number(status) !== ArtifactStatus.Default) {
          if (tx.reveal && Number(status) === ArtifactStatus.Charging)
            tx.bomb = { kind: "bombCharge", id: Number(key), tick: chargeTick };
          if (tx.reveal && Number(status) === ArtifactStatus.Broken)
            tx.bomb = {
              kind: "bombLaunch",
              id: Number(key),
              tick: activateTick,
            };
          continue;
        }
        // The single-use Bloom is broken on activation. ArtifactSystem writes
        // the consumed item immediately before persisting its planet at the same tick.
        if (index === 4 && Number(status) === ArtifactStatus.Broken) {
          tx.bloomTick = activateTick;
          continue;
        }
        if (index === 1 || index === 4 || index === 5 || index === 6)
          tx.artifacts.set(key, {
            kind: "forge",
            index,
            rarity,
            id: Number(key),
          });
      } else if (tableId === tables.ArtifactOwner.tableId) {
        const { planet } = decodeValueArgs(ownerSchema, args);
        tx.owners.set(key, locationIdFromHexStr(planet));
      } else if (tableId === tables.PlanetFlags.tableId) {
        const { flags } = decodeValueArgs(flagsSchema, args);
        const location = locationIdFromHexStr(key);
        if (flags & 1n) tx.explored.add(location);
        // destroy / destroyBls reveal exactly the planet that was destroyed.
        if ((flags & 16n) !== 0n && tx.reveal === location) {
          events.push({ kind: "bombDestroy", planet: location });
          tx.reveal = undefined;
        }
      } else if (tableId === tables.Planet.tableId) {
        tx.planet = locationIdFromHexStr(key);
        if (tx.cannon) {
          if (
            decodeValueArgs(planetSchema, args).lastUpdateTick ===
            tx.cannon.tick
          )
            events.push({ kind: tx.cannon.kind, planet: tx.planet });
          tx.cannon = undefined;
        }
        if (tx.bomb) {
          const { lastUpdateTick } = decodeValueArgs(planetSchema, args);
          const { kind, id, tick } = tx.bomb;
          if (
            lastUpdateTick === tick &&
            (kind === "bombCharge" || tx.reveal === tx.planet)
          )
            events.push({ kind, id, planet: tx.planet });
          tx.bomb = undefined;
          tx.reveal = undefined;
        }
        if (tx.bloomTick !== undefined) {
          const { lastUpdateTick } = decodeValueArgs(planetSchema, args);
          if (lastUpdateTick === tx.bloomTick)
            events.push({ kind: "bloom", planet: tx.planet });
          tx.bloomTick = undefined;
        }
      } else if (tableId === tables.PlanetMaterial.tableId) {
        tx.materials.set(Number(keyTuple[1]), locationIdFromHexStr(key));
      } else if (
        key.slice(-40).toLowerCase() === this.player.slice(-40).toLowerCase()
      ) {
        if (tableId === tables.PlayerScore.tableId) {
          const { score } = decodeValueArgs(scoreSchema, args);
          tx.points = score - this.score;
          this.score = score;
        } else if (tableId === tables.PlayerWithdrawSilver.tableId) {
          if (tx.points === undefined)
            (tx.beforeScore ??= []).push({ material: 0, amount: 0n });
          // Silver converts 1:1. The planet write precedes the withdrawal record.
          if (tx.planet && tx.points && tx.points > 0n) {
            events.push({
              kind: "score",
              hash,
              planet: tx.planet,
              material: 0,
              amount: tx.points,
              points: tx.points,
            });
          }
          tx.points = undefined;
          tx.planet = undefined;
          tx.materials.clear();
        } else if (tableId === tables.PlayerWithdrawMaterial.tableId) {
          const material = Number(keyTuple[1]);
          const total = decodeValueArgs(withdrawSchema, args).amount;
          const amount = total - (this.withdrawn.get(material) ?? 0n);
          this.withdrawn.set(material, total);
          if (tx.points === undefined)
            (tx.beforeScore ??= []).push({ material, amount });
          const planet = tx.materials.get(material) ?? tx.planet;
          if (planet && amount > 0n && tx.points && tx.points > 0n) {
            events.push({
              kind: "score",
              hash,
              planet,
              amount,
              material,
              points: tx.points,
            });
          }
          tx.points = undefined;
          tx.planet = undefined;
          tx.materials.clear();
        }
      }
    }
    // Merely moving or activating an artifact doesn't mark a foundry explored.
    discover();
    return events;
  }
}
