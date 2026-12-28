import type { PinkZone } from "@df/types";
import { expect, it, vi } from "vitest";
import type { GameGLManager } from "../WebGL/GameGLManager";
import { PinkZoneRenderer } from "./PinkZoneRenderer";

it("moves the bomb between confirmed blocks using the shared flight animation clock", () => {
  const origin = { x: 0, y: 0 };
  const zone = {
    coords: { x: 120, y: 0 },
    radius: 500,
    launchTick: 100,
    arrivalTick: 220,
  } as PinkZone;
  const confirmedTick = 120;
  const anchor = 100_000;
  const position = vi.fn();
  const renderer = {
    now: anchor,
    currentTick: confirmedTick,
    context: {
      getLocationOfPlanet: () => ({ coords: origin }),
      getCurrentTick: () => renderer.currentTick,
      getCurrentTickerRate: () => 10,
      getPinkZones: () => [zone],
      convertTickToMs: (tick: number, animate = false) => {
        const elapsed = animate ? Math.min(3000, renderer.now - anchor) : 0;
        return renderer.now + (tick - confirmedTick) * 100 - elapsed;
      },
    },
    circleRenderer: { queueCircleWorld: vi.fn() },
    lineRenderer: { queueLineWorld: position },
    overlay2dRenderer: { queueFlight: vi.fn() },
    textRenderer: { queueTextWorld: vi.fn() },
    getViewport: () => ({
      worldToCanvasCoords: (point: typeof origin) => point,
      viewportWidth: 800,
      viewportHeight: 600,
    }),
  };
  const pink = new PinkZoneRenderer({ renderer } as unknown as GameGLManager);

  for (const [elapsed, x] of [
    [0, 20],
    [750, 27.5],
    [1500, 35],
    [3000, 50],
    [3700, 50],
  ]) {
    position.mockClear();
    renderer.now = anchor + elapsed;
    pink.queuePinkZones();
    expect(position.mock.calls[0][1].x).toBeCloseTo(x);
    expect(renderer.textRenderer.queueTextWorld).not.toHaveBeenCalled();
  }

  position.mockClear();
  renderer.currentTick = zone.arrivalTick;
  pink.queuePinkZones();
  expect(position).not.toHaveBeenCalled();
  expect(renderer.textRenderer.queueTextWorld).toHaveBeenCalledOnce();
});
