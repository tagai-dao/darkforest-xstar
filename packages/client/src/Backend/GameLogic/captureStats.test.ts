import { describe, expect, it } from "vitest";
import { address } from "@df/serde";
import {
  EffectType,
  PlanetType,
  type Planet,
  type QueuedArrival,
} from "@df/types";
import { captureStats } from "./captureStats";
import { arrive } from "./ArrivalUtils";

const me = address("0x1111111111111111111111111111111111111111");
const enemy = address("0x2222222222222222222222222222222222222222");
const metadata = {
  populationCap: 100000n,
  populationGrowth: 20,
  range: 123,
  speed: 170,
  defense: 100,
};
const base = captureStats(
  metadata,
  [true, false, false, true, false, false],
  [],
);
function battle(energy: number, allied = false, player = enemy) {
  const planet = {
    owner: me,
    locationId: "abc",
    junkOwner: me,
    upgradeState: [1, 1, 1],
    energy: 100,
    energyCap: 345.6,
    energyGrowth: 0.034,
    defense: 120,
    speed: 595,
    range: 153,
    planetType: PlanetType.PLANET,
    silver: 123,
    silverSpent: 240,
    silverCap: 500,
    materials: [{ materialId: 3, materialAmount: 5 }],
    heldArtifactIds: ["01"],
    lastUpdated: 10,
    addJunkTick: 10,
    postCaptureStats: base,
  } as unknown as Planet;
  const move = {
    player,
    toPlanet: "abc",
    energyArriving: energy,
    arrivalTick: 10,
    silverMoved: 10,
  } as QueuedArrival;
  return arrive(
    planet,
    [],
    move,
    undefined,
    {} as never,
    { inSameGuildAtTick: () => allied } as never,
  );
}
describe("capture reset", () => {
  it("uses old defense before restoring base values and natural bonuses", () => {
    const { previous, current } = battle(125);
    expect(previous.defense).toBe(120);
    expect(current).toMatchObject({
      owner: enemy,
      energy: 5,
      energyCap: 200,
      energyGrowth: 0.02,
      range: 123,
      speed: 340,
      defense: 100,
      upgradeState: [0, 0, 0],
      silverSpent: 0,
      silver: 133,
      heldArtifactIds: ["01"],
      materials: [{ materialId: 3, materialAmount: 5 }],
    });
  });
  it("keeps the contract minimum garrison on exact capture", () => {
    expect(battle(120).current.energy).toBe(0.001);
  });
  it("preserves upgrades on unsuccessful attacks and reinforcements", () => {
    for (const result of [
      battle(119.999),
      battle(125, true),
      battle(125, false, me),
    ])
      expect(result.current).toMatchObject({
        owner: me,
        upgradeState: [1, 1, 1],
        defense: 120,
      });
  });
  it("retains artifact modifiers without inheriting upgrade multipliers", () => {
    expect(
      captureStats(
        metadata,
        [false, false, false, false, true, false],
        [
          { artifactIndex: 6, effectType: EffectType.STAT, id: 2 },
          { artifactIndex: 1, effectType: EffectType.STAT, id: 0 },
        ],
      ),
    ).toMatchObject({ defense: 60, speed: 85, range: 61 });
  });
});
