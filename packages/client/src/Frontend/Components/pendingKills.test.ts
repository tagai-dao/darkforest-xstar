import { EMPTY_ADDRESS } from "@df/constants";
import { address } from "@df/serde";
import { PlanetType } from "@df/types";
import { expect, it } from "vitest";
import { pendingKills } from "./pendingKills";

const me = address("0x00000000000000000000000000000000f0010001");
const enemy = address("0x15d34aaf54267db7d7c367839aaf71a00a2c6a65");
const target = {
  owner: enemy,
  junkOwner: EMPTY_ADDRESS,
  defense: 300,
  energy: 4000,
  energyGrowth: 12,
  energyCap: 6000,
  lastUpdated: 1,
  addJunkTick: 0,
  planetType: PlanetType.PLANET,
};
const hit = { captain: me, arrivalTick: 5n, population: 2966747n };
const hostile = () => false;
it("keeps the same total across partial and complete settlement of three real hits", () => {
  const second = { ...hit, arrivalTick: 9n };
  const third = { ...hit, arrivalTick: 14n, population: 1591277n };
  const other = { ...target, defense: 150, energy: 1200 };
  const b = pendingKills(me, other, [third], 14, hostile);
  const a = pendingKills(me, target, [hit, second], 14, hostile);
  expect(a + b).toBe(3038681n);
  const afterFirst = { ...target, energy: 3011.085, lastUpdated: 5 };
  expect(
    988915n + pendingKills(me, afterFirst, [second], 14, hostile) + b,
  ).toBe(a + b);
  expect(1977830n + pendingKills(me, target, [], 14, hostile) + b).toBe(a + b);
  expect(3038681n + pendingKills(me, other, [], 14, hostile)).toBe(a + b);
});
it("ignores unarrived fleets, friendly moves and neutral garrisons", () => {
  expect(pendingKills(me, target, [hit], 4, hostile)).toBe(0n);
  expect(pendingKills(me, target, [hit], 5, () => true)).toBe(0n);
  expect(
    pendingKills(me, { ...target, owner: EMPTY_ADDRESS }, [hit], 5, hostile),
  ).toBe(0n);
});
it("credits only the remaining defenders and handles ownership changes in queue order", () => {
  const weak = { ...target, energy: 250 };
  expect(pendingKills(me, weak, [hit, hit], 5, hostile)).toBe(250000n);
  expect(
    pendingKills(
      me,
      weak,
      [
        {
          ...hit,
          population: 900000n, // 900 - 250 × 3 leaves 150 under the new owner.
          captain: address("0x0000000000000000000000000000000000000003"),
        },
        hit,
      ],
      5,
      hostile,
    ),
  ).toBe(150000n);
});

it("uses reset defense for the next hostile arrival in the same tick", () => {
  const third = address("0x0000000000000000000000000000000000000003");
  const upgraded = {
    ...target,
    energy: 100,
    defense: 300,
    postCaptureStats: {
      defense: 100,
      energyCap: 5000,
      energyGrowth: 10,
      speed: 123,
      range: 123,
    },
  };
  expect(
    pendingKills(
      me,
      upgraded,
      [
        { ...hit, captain: third, population: 500000n },
        { ...hit, population: 150000n },
      ],
      5,
      hostile,
    ),
  ).toBe(150000n);
});
