import { CONTRACT_PRECISION, EMPTY_ADDRESS } from "@df/constants";

// Mirror Move._recordEnemyPopulationDestroyed using the local pre-arrival
// snapshot. PlayerKillStats itself settles later, on a world write.
export function attackKills(
  account: string,
  attacker: string,
  defender: string,
  friendly: boolean,
  arriving: number,
  garrison: number,
  defense: number,
) {
  if (
    friendly ||
    attacker.toLowerCase() !== account.toLowerCase() ||
    defender.toLowerCase() === EMPTY_ADDRESS ||
    defender.toLowerCase() === attacker.toLowerCase() ||
    ![arriving, garrison, defense].every((n) => Number.isFinite(n) && n > 0)
  )
    return 0;
  const damage = Math.floor(
    (Math.round(arriving * CONTRACT_PRECISION) * 100) / defense,
  );
  const destroyed = Math.min(
    Math.floor(garrison * CONTRACT_PRECISION + 1e-7),
    damage,
  );
  return destroyed / CONTRACT_PRECISION;
}
