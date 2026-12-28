import { expect, it } from "vitest";
import { getFlightTiming } from "./flightTiming";

it("counts down each second when confirmed blocks advance every two seconds", () => {
  const labels = [];
  for (let elapsed = 0; elapsed <= 6000; elapsed += 1000) {
    const confirmedMs = Math.floor(elapsed / 2000) * 2000;
    const clock = {
      convertTickToMs: (tick: number, animate = false, now = elapsed + 2) =>
        tick * 100 + (animate ? 0 : now - confirmedMs),
      getCurrentTickerRate: () => 10,
    };
    const timing = getFlightTiming(clock, elapsed, confirmedMs / 100, 0, 160);
    labels.push(timing.timeLeft);
  }
  expect(labels).toEqual([16, 15, 14, 13, 12, 11, 10]);
});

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
