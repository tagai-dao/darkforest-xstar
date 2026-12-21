import { CONTRACT_PRECISION, EMPTY_ADDRESS } from "@df/constants";
import { address } from "@df/serde";
import { PlanetType, type EthAddress, type Planet } from "@df/types";

type Target = Pick<
  Planet,
  | "owner"
  | "junkOwner"
  | "lastUpdated"
  | "addJunkTick"
  | "energy"
  | "energyCap"
  | "energyGrowth"
  | "planetType"
  | "defense"
  | "postCaptureStats"
>;
type Flight = { captain: string; arrivalTick: bigint; population: bigint };
const raw = (value: number) => BigInt(Math.round(value * CONTRACT_PRECISION));

// Only replay the active queue, starting from the persisted planet, never the
// map's already advanced planet. Other captains can change the next defender.
export function pendingKills(
  player: string,
  planet: Target,
  flights: Flight[],
  now: number,
  allied: (a: EthAddress, b: EthAddress, tick: number) => boolean,
) {
  let owner = planet.owner;
  let population = raw(planet.energy);
  let last = Math.max(planet.lastUpdated, planet.addJunkTick || 0);
  let stats: Pick<Planet, "defense" | "energyCap" | "energyGrowth"> = planet;
  let kills = 0n;
  for (const move of flights) {
    const tick = Number(move.arrivalTick);
    if (tick > now) break;
    const cap = raw(stats.energyCap);
    const defense = BigInt(Math.floor(stats.defense));
    if (
      tick > last &&
      owner !== EMPTY_ADDRESS &&
      owner === planet.junkOwner &&
      population > 0n &&
      stats.energyGrowth > 0 &&
      cap > 0n
    ) {
      const growth = Math.exp(
        (-4 * stats.energyGrowth * (tick - last)) / stats.energyCap,
      );
      population = BigInt(
        Math.floor(
          Number(cap) / (1 + growth * (Number(cap) / Number(population) - 1)),
        ),
      );
    }
    last = tick;
    const captain = address(move.captain);
    if (
      captain === owner ||
      (owner !== EMPTY_ADDRESS && allied(captain, owner, tick))
    ) {
      population += move.population;
    } else {
      const damage = (move.population * 100n) / defense;
      if (captain === player && owner !== EMPTY_ADDRESS)
        kills += damage < population ? damage : population;
      if (damage < population) population -= damage;
      else {
        if (owner !== EMPTY_ADDRESS && planet.postCaptureStats)
          stats = planet.postCaptureStats;
        owner = captain;
        population = move.population - (population * defense) / 100n || 1n;
      }
    }
    if (planet.planetType === PlanetType.SILVER_BANK && population > cap)
      population = cap;
  }
  return kills;
}
