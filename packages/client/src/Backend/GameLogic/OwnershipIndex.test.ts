import { EMPTY_ADDRESS } from "@df/constants";
import { address, locationIdFromHexStr } from "@df/serde";
import type { Planet } from "@df/types";
import { it, expect, vi } from "vitest";
import { GameObjects } from "./GameObjects";
import { TickerUtils } from "./TickerUtils";

vi.mock("../../Frontend/Game/NotificationManager", () => ({ default: {} }));

it("tracks both sides of ownership changes without scanning neutral planets", () => {
  const owner = address("0x1111111111111111111111111111111111111111");
  const enemy = address("0x2222222222222222222222222222222222222222");
  const planets = [owner, enemy, EMPTY_ADDRESS].map(
    (who, i) =>
      ({
        locationId: locationIdFromHexStr(String(i + 1).padStart(64, "0")),
        owner: who,
        lastUpdated: 10,
      }) as Planet,
  );
  const all = new Map(planets.map((p) => [p.locationId, p]));
  const clock = vi
    .spyOn(TickerUtils.prototype, "getCurrentTick")
    .mockReturnValue(10);
  try {
    const objects = new GameObjects(
      owner,
      all,
      new Set(),
      new Map(),
      new Map(),
      [],
      new Map(),
      new Map(),
      {} as never,
      100000,
      {} as never,
    );
    const scan = vi.spyOn(all, "values");
    expect(objects.getAllOwnedPlanets()).toEqual(planets.slice(0, 2));
    objects.updatePlanet(planets[2].locationId, (p) => (p.owner = owner));
    objects.updatePlanet(
      planets[1].locationId,
      (p) => (p.owner = EMPTY_ADDRESS),
    );
    expect(objects.getAllOwnedPlanets()).toEqual([planets[0], planets[2]]);
    expect(scan).not.toHaveBeenCalled();
  } finally {
    clock.mockRestore();
  }
});
