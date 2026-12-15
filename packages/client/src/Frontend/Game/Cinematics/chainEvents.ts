import { locationIdFromHexStr } from "@df/serde";
import type { LocationId } from "@df/types";
import {
  decodeValueArgs,
  getSchemaTypes,
  getValueSchema,
} from "@latticexyz/protocol-parser/internal";
import type { StorageAdapterBlock } from "@latticexyz/store-sync";
import mudConfig from "contracts/mud.config";

import type { Notice, Result } from "./director";

const tables = mudConfig.namespaces.df.tables;
const artifactSchema = getSchemaTypes(getValueSchema(tables.Artifact));
const ownerSchema = getSchemaTypes(getValueSchema(tables.ArtifactOwner));
const flagsSchema = getSchemaTypes(getValueSchema(tables.PlanetFlags));
const scoreSchema = getSchemaTypes(getValueSchema(tables.PlayerScore));
const withdrawSchema = getSchemaTypes(
  getValueSchema(tables.PlayerWithdrawMaterial),
);

type Transaction = {
  artifacts: Map<string, Result>;
  owners: Map<string, LocationId>;
  explored: Set<LocationId>;
  materials: Map<number, LocationId>;
  points?: bigint;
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
      for (const [id, result] of tx.artifacts) {
        const planet = tx.owners.get(id);
        if (planet && tx.explored.has(planet))
          events.push({ ...result, planet });
      }
    };
    for (const log of block.logs) {
      if (
        !log.transactionHash ||
        log.removed ||
        log.eventName !== "Store_SetRecord"
      )
        continue;
      if (log.transactionHash !== hash) {
        discover();
        tx = transaction();
        hash = log.transactionHash;
      }
      const { tableId, keyTuple } = log.args;
      const key = keyTuple[0];
      if (!key) continue;
      if (tableId === tables.ProspectedPlanet.tableId) {
        events.push({ kind: "prospect", planet: locationIdFromHexStr(key) });
        continue;
      }
      if (
        ![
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
      if (tableId === tables.Artifact.tableId) {
        const { artifactIndex: index, rarity } = decodeValueArgs(
          artifactSchema,
          log.args,
        );
        if (index === 1 || index === 4 || index === 5 || index === 6)
          tx.artifacts.set(key, {
            kind: "forge",
            index,
            rarity,
            id: Number(key),
          });
      } else if (tableId === tables.ArtifactOwner.tableId) {
        const { planet } = decodeValueArgs(ownerSchema, log.args);
        tx.owners.set(key, locationIdFromHexStr(planet));
      } else if (tableId === tables.PlanetFlags.tableId) {
        const { flags } = decodeValueArgs(flagsSchema, log.args);
        if (flags & 1n) tx.explored.add(locationIdFromHexStr(key));
      } else if (tableId === tables.Planet.tableId) {
        tx.planet = locationIdFromHexStr(key);
      } else if (tableId === tables.PlanetMaterial.tableId) {
        tx.materials.set(Number(keyTuple[1]), locationIdFromHexStr(key));
      } else if (
        key.slice(-40).toLowerCase() === this.player.slice(-40).toLowerCase()
      ) {
        if (tableId === tables.PlayerScore.tableId) {
          const { score } = decodeValueArgs(scoreSchema, log.args);
          tx.points = score - this.score;
          this.score = score;
        } else if (tableId === tables.PlayerWithdrawSilver.tableId) {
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
          const total = decodeValueArgs(withdrawSchema, log.args).amount;
          const amount = total - (this.withdrawn.get(material) ?? 0n);
          this.withdrawn.set(material, total);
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
