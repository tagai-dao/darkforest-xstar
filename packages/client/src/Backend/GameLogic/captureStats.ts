import { CONTRACT_PRECISION } from "@df/constants";
import {
  EffectType,
  type Effect,
  type PlanetBonus,
  type Planet,
} from "@df/types";

type Metadata = {
  populationCap: bigint | number;
  populationGrowth: bigint | number;
  range: number;
  speed: number;
  defense: number;
};

// Replay from original metadata. Reversing rounded upgrades loses precision.
export function captureStats(
  meta: Metadata,
  bonus: PlanetBonus,
  effects: Effect[],
): NonNullable<Planet["postCaptureStats"]> {
  const stats = {
    energyCap:
      (Number(meta.populationCap) * (bonus[0] ? 2 : 1)) / CONTRACT_PRECISION,
    energyGrowth:
      (Number(meta.populationGrowth) * (bonus[1] ? 2 : 1)) / CONTRACT_PRECISION,
    range: Number(meta.range) * (bonus[2] ? 2 : 1),
    speed: Number(meta.speed) * (bonus[3] ? 2 : 1),
    defense: Number(meta.defense) * (bonus[4] ? 2 : 1),
  };
  // Installed STAT effects survive capture. BEFORE_MOVE remains a departure preview.
  for (const effect of effects) {
    if (effect.effectType !== EffectType.STAT) continue;
    if (effect.artifactIndex === 1 && effect.id === 0) {
      stats.range = Math.floor(stats.range / 2);
      stats.speed = Math.floor(stats.speed / 2);
    } else if (effect.artifactIndex === 6 && effect.id < 5) {
      stats.defense = Math.floor((stats.defense * (50 - 10 * effect.id)) / 100);
    } else if (effect.artifactIndex === 6 && effect.id <= 9) {
      stats.range *= 2;
      stats.speed *= (effect.id - 4) * 5;
    }
  }
  const cannon = effects.find(
    (e) =>
      e.artifactIndex === 6 &&
      e.effectType === EffectType.BEFORE_MOVE &&
      e.id <= 4,
  );
  if (cannon) {
    stats.range *= 2;
    stats.speed *= (cannon.id + 1) * 5;
  }
  return stats;
}
