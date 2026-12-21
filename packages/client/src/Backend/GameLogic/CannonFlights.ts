import { locationIdFromHexStr } from "@df/serde";
import type { LocationId, QueuedArrival } from "@df/types";
import {
  decodeValueArgs,
  getSchemaTypes,
  getValueSchema,
} from "@latticexyz/protocol-parser/internal";
import type { StorageAdapterBlock } from "@latticexyz/store-sync";
import config from "contracts/mud.config";
import { Subject } from "rxjs";

const { Move, PlanetEffects } = config.namespaces.df.tables;
const moveSchema = getSchemaTypes(getValueSchema(Move));
const effectSchema = getSchemaTypes(getValueSchema(PlanetEffects));
type Flight = Pick<
  QueuedArrival,
  "fromPlanet" | "toPlanet" | "departureTick" | "arrivalTick"
> & { eventId: string; player: string };
type Fire = Flight & { rarity: number };
function key(f: Flight) {
  return [
    f.eventId,
    f.fromPlanet,
    f.toPlanet,
    f.departureTick,
    f.arrivalTick,
    f.player.toLowerCase(),
  ].join(":");
}

// Each packed 24-bit effect is source | trigger | variant. Only BEFORE_MOVE
// from the Photoid Cannon counts. Charging, cargo and stat buffs do not.
export function armedCannon(num: number, effects: bigint) {
  for (let i = 0; i < Math.min(10, num); i++, effects >>= 24n) {
    const id = Number(effects & 0xffffffn);
    if (id >= 0x060200 && id <= 0x060204) return id - 0x060200 + 1;
  }
  return 0;
}

export class CannonFlights {
  readonly fired = new Subject<Fire>();
  private armed = new Map<LocationId, number>();
  private routes = new Map<string, number>();
  constructor(private storageKey?: string) {
    if (!storageKey) return;
    try {
      const rows = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      for (const [id, tier] of rows.slice(-256)) {
        if (
          typeof id === "string" &&
          Number.isInteger(tier) &&
          tier > 0 &&
          tier <= 5
        )
          this.routes.set(id, tier);
      }
    } catch {
      /* Cache unavailable. Live detection still works. */
    }
  }
  seed(planet: LocationId, num: number, effects: bigint) {
    const tier = armedCannon(num, effects);
    if (tier) this.armed.set(planet, tier);
    else this.armed.delete(planet);
  }
  isArmed(id: LocationId) {
    return this.armed.has(id);
  }
  // Preserve a brief visual trace when the flight itself lasts less than a frame.
  wake?: {
    from: LocationId;
    to: LocationId;
    arrivalTick: number;
    started: number;
  };
  rarity(v: Flight) {
    return this.routes.size ? this.routes.get(key(v)) : undefined;
  }

  read({ logs }: StorageAdapterBlock) {
    let hash: string | undefined;
    let candidate: Fire | undefined;
    let dirty = false;
    for (const log of logs) {
      if (log.removed || log.eventName !== "Store_SetRecord") continue;
      const { tableId, keyTuple } = log.args;
      if (tableId !== PlanetEffects.tableId && tableId !== Move.tableId)
        continue;
      if (hash !== log.transactionHash) {
        candidate = undefined;
        hash = log.transactionHash;
      }
      const planet = locationIdFromHexStr(keyTuple[0]);
      if (tableId === Move.tableId) {
        candidate = undefined;
        if (!hash || !this.armed.size) continue;
        const m = decodeValueArgs(moveSchema, log.args);
        const fromPlanet = locationIdFromHexStr(m.from);
        const rarity = this.armed.get(fromPlanet);
        if (rarity)
          candidate = {
            eventId: String(m.id),
            player: m.captain,
            fromPlanet,
            toPlanet: planet,
            rarity,
            departureTick: Number(m.departureTick),
            arrivalTick: Number(m.arrivalTick),
          };
        continue;
      }
      const { num, effects } = decodeValueArgs(effectSchema, log.args);
      this.seed(planet, num, effects);
      // MoveSystem queues the fleet before writing the cleared source effects.
      // A recall reuses the ID, but has a different direction and timing.
      if (candidate && candidate.fromPlanet === planet) {
        const flight = candidate;
        candidate = undefined;
        if (this.armed.has(planet) || this.rarity(flight)) continue;
        this.routes.set(key(flight), flight.rarity);
        if (this.routes.size > 256)
          this.routes.delete(this.routes.keys().next().value!);
        dirty = true;
        this.fired.next(flight);
      }
    }
    if (dirty && this.storageKey)
      try {
        localStorage.setItem(this.storageKey, JSON.stringify([...this.routes]));
      } catch {
        /* optional display cache */
      }
  }
}
