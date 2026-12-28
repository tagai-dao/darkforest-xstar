import { expect, it } from "vitest";
import { getFlightTiming } from "./flightTiming";

it("keeps the countdown stable across frames with the same game tick", () => {
  const frameTime = 100_000;
  const departureTick = 100;
  const arrivalTick = 220;
  let clockReadDelay = 0;
  const clock = {
    convertTickToMs: (tick: number) =>
      frameTime + clockReadDelay + (tick - 120) * 100,
    getCurrentTickerRate: () => 10,
  };
  const secondsAt = (tick: number) =>
    getFlightTiming(clock, frameTime, tick, departureTick, arrivalTick)
      .timeLeft;

  expect(secondsAt(120)).toBe(10);
  clockReadDelay = 1;
  expect(secondsAt(120)).toBe(10);
  expect(secondsAt(130)).toBe(9);
  expect(secondsAt(219)).toBe(1);
  expect(secondsAt(220)).toBe(0);
});
