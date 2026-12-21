import type { LocationId } from "@df/types";
import { expect, it, vi } from "vitest";
import { CannonCamera, cannonFrame } from "./cannonCamera";

const shot = {
  eventId: "130",
  fromPlanet: "a" as LocationId,
  toPlanet: "b" as LocationId,
  departureTick: 97272795,
};
it("keeps both ends of #130 visible even at 1000 ticks per second", () => {
  const a = { x: 11063, y: -1783 },
    b = { x: 11267, y: -3663 };
  for (const [w, h] of [
    [1280, 720],
    [390, 844],
    [1440, 810],
  ]) {
    const { center, width } = cannonFrame(a, b, 16, w, h);
    for (const p of [a, b]) {
      const x = w / 2 + ((p.x - center.x) * w) / width,
        y = h / 2 - ((p.y - center.y) * w) / width;
      expect(x).toBeGreaterThan(70);
      expect(x).toBeLessThan(w - (w >= 800 ? 360 : 0));
      expect(y).toBeGreaterThan(90);
      expect(y).toBeLessThan(h - 90);
    }
  }
});
it("waits for the muzzle to finish before showing the matching arrival, once", () => {
  const cam = new CannonCamera(),
    play = vi.fn();
  cam.begin(shot);
  expect(cam.defer({ ...shot, eventId: "131" }, play)).toBe(false);
  expect(
    cam.defer(
      { ...shot, fromPlanet: shot.toPlanet, toPlanet: shot.fromPlanet },
      play,
    ),
  ).toBe(false);
  expect(cam.defer(shot, play)).toBe(true);
  expect(cam.defer(shot, play)).toBe(true);
  expect(play).not.toHaveBeenCalled();
  cam.finish();
  cam.finish();
  expect(play).toHaveBeenCalledTimes(1);
  cam.begin(shot);
  cam.defer(shot, play);
  cam.clear();
  cam.finish();
  expect(play).toHaveBeenCalledTimes(1);
});
