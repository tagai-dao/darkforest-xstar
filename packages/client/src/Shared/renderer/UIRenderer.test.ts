import type { LocatablePlanet } from "@df/types";
import { expect, it, vi } from "vitest";

import { PlanetRenderManager } from "./Entities/PlanetRenderManager";
import type { Renderer } from "./Renderer";
import { getInnerCircleLabelPosition, UIRenderer } from "./UIRenderer";
import type { GameGLManager } from "./WebGL/GameGLManager";

it("places the inner-circle label on the visible arc when the circle center is offscreen", () => {
  const center = { x: -200, y: -300 };
  const label = getInnerCircleLabelPosition(center, 460, 800, 600);
  expect(label).toBeDefined();
  if (!label) return;
  expect(label.x).toBeGreaterThanOrEqual(42);
  expect(label.y).toBeGreaterThanOrEqual(24);
  expect(Math.hypot(label.x - center.x, label.y - center.y)).toBeCloseTo(460);
});

it("does not show a floating progress label when the ring is outside the viewport", () => {
  expect(
    getInnerCircleLabelPosition({ x: 400, y: 300 }, 1000, 800, 600),
  ).toBeUndefined();
});

it("draws the three wormhole reference rings and the actual energy ring at the source", () => {
  const planet = {
    location: { coords: { x: 120, y: -10 } },
    owner: "0x0000000000000000000000000000000000000001",
    energy: 800,
    energyCap: 1000,
    range: 100,
  } as LocatablePlanet;
  const queueCircleWorld = vi.fn();
  const queueTextWorld = vi.fn();
  const getWormholeRangePreview = vi.fn<
    Renderer["context"]["getWormholeRangePreview"]
  >(() => ({
    planet,
    rangeMultiplier: 4,
    forces: 100,
  }));
  const getForcesSending = vi.fn(() => 50);
  const renderer = {
    context: {
      getWormholeRangePreview,
      getSelectedPlanet: () => planet,
      getHoveringOverPlanet: () => undefined,
      getArtifactSending: () => undefined,
      isAbandoning: () => false,
      getForcesSending,
    },
    circleRenderer: { queueCircleWorld, flush: vi.fn() },
    textRenderer: { queueTextWorld },
  } as unknown as Renderer;
  renderer.planetRenderManager = Object.assign(
    Object.create(PlanetRenderManager.prototype) as PlanetRenderManager,
    { renderer },
  );
  const ui = new UIRenderer({ renderer } as GameGLManager);

  ui.queueSelectedRangeRing();
  expect(queueCircleWorld).toHaveBeenCalledTimes(4);
  const expectedRadii = [Math.log2(20), Math.log2(10), Math.log2(5), 1];
  for (const [index, call] of queueCircleWorld.mock.calls.entries()) {
    expect(call[0]).toEqual(planet.location.coords);
    expect(call[1]).toBeCloseTo(expectedRadii[index] * 400);
  }
  expect(queueTextWorld.mock.calls.map(([label]) => label)).toEqual([
    "100%",
    "50%",
    "25%",
    "100",
  ]);
  expect(getForcesSending).not.toHaveBeenCalled();

  getWormholeRangePreview.mockReturnValueOnce(undefined);
  queueCircleWorld.mockClear();
  ui.queueSelectedRangeRing();
  expect(queueCircleWorld.mock.calls[0][1]).toBeCloseTo(Math.log2(20) * 100);
  expect(queueCircleWorld.mock.calls[3][1]).toBeCloseTo(300);
});
