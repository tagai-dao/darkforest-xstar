import type { LocatablePlanet } from "@df/types";
import { describe, expect, it, vi } from "vitest";

import Viewport, { chooseInitialView } from "./Viewport";

describe("chooseInitialView", () => {
  const home = { x: 79942, y: 62 };
  const stored = {
    widthInWorldUnits: 240,
    centerWorldCoords: { x: 1200, y: -400 },
  };

  it("uses the saved view when one exists", () => {
    expect(chooseInitialView(stored, home)).toBe("stored");
  });

  it("returns to home only when nothing was saved", () => {
    expect(chooseInitialView(undefined, home)).toBe("home");
  });

  it("does not treat the origin as a home", () => {
    expect(chooseInitialView(undefined, { x: 0, y: 0 })).toBe("planet");
  });
});

describe("world overview", () => {
  const radius = 100000;
  const home = { x: 79942, y: -820 };
  const cursor = { x: 167, y: 115 };

  function camera(width: number, height: number): Viewport {
    const view: Viewport = Object.assign(Object.create(Viewport.prototype), {
      gameUIManager: { getWorldRadius: () => radius },
      canvas: { width, height },
      viewportWidth: width,
      viewportHeight: height,
      centerWorldCoords: { ...home },
      mouseSensitivity: 1.001,
      mouseLastCoords: cursor,
    });
    view.focus(home, 240);
    return view;
  }

  function expectOverview(view: Viewport) {
    expect(view.getViewportPosition()).toEqual({ x: 0, y: 0 });
    expect(view.worldToCanvasDist(radius)).toBeCloseTo(
      Math.min(view.viewportWidth, view.viewportHeight) / 2,
    );
    expect(view.heightInWorldUnits).toBeCloseTo(
      view.viewportHeight * view.scale,
    );
  }

  it.each([
    [1920, 1080],
    [390, 844],
    [1024, 1024],
    [3440, 1440],
  ])(
    "stops even an oversized off-centre wheel step at the whole world on %ix%i",
    (w, h) => {
      const view = camera(w, h);
      view.onScroll(10000);
      expectOverview(view);
      view.moveLeft();
      view.moveUp();
      view.zoomOut();
      view.onScroll(1e8);
      expectOverview(view);
      view.zoomIn();
      expect(view.widthInWorldUnits).toBeLessThan(view.maxWorldWidth);
    },
  );

  it("fits stale saves and preserves the overview on rotation without a cursor", () => {
    const view = camera(1440, 900);
    view.setData({ widthInWorldUnits: radius * 4, centerWorldCoords: home });
    expectOverview(view);
    view.mouseLastCoords = undefined;
    view.canvas.width = 900;
    view.canvas.height = 1440;
    view.onWindowResize();
    expectOverview(view);
    view.canvas.width = 2000;
    view.onWindowResize();
    expectOverview(view);
    view.focus(home, 96);
    expect(view.centerWorldCoords).toEqual(home);
    view.setWorldHeight(1e6);
    expectOverview(view);
  });

  it("preserves cursor anchoring while zooming in and out at local scales", () => {
    const view = camera(1536, 900);
    const point = view.canvasToWorldCoords(cursor);
    for (const delta of [120, -380, -10000, 35]) {
      view.onScroll(delta);
      const after = view.canvasToWorldCoords(cursor);
      expect(after.x).toBeCloseTo(point.x);
      expect(after.y).toBeCloseTo(point.y);
    }
  });

  it.each([
    [1440, 900],
    [390, 844],
  ])(
    "frames low- and high-level planets at readable sizes on %ix%i",
    (width, height) => {
      const view = camera(width, height);
      Object.assign(view.gameUIManager, {
        getRadiusOfPlanetLevel: (level: number) => (level === 0 ? 1 : 486),
      });
      view.onScroll(10000);
      const widths = [0, 6].map((planetLevel) => {
        const coords = { x: home.x + planetLevel, y: home.y };
        const planet = { planetLevel, location: { coords } } as LocatablePlanet;
        view.zoomPlanet(planet, 14);
        expect(view.getViewportPosition()).toEqual(coords);
        const radius = planetLevel === 0 ? 1 : 486;
        expect(view.worldToCanvasDist(2 * radius)).toBeCloseTo(
          Math.min(width, height) / 7,
        );
        return view.widthInWorldUnits;
      });
      expect(widths[1]).toBeGreaterThan(widths[0]);
    },
  );
});

describe("launch line audio", () => {
  function drag() {
    const origin = { x: 0, y: 0 };
    const source = { location: { coords: origin } };
    const ui = {
      getMouseDownPlanet: () => source,
      canLaunchFrom: () => true,
      getHoveringOverCoords: () => origin,
      getIsChoosingTargetPlanet: () => false,
      isPickingWormholeTarget: () => false,
      isAbandoning: () => false,
      playGearSound: vi.fn(),
    };
    const view: Viewport = Object.assign(Object.create(Viewport.prototype), {
      gameUIManager: ui,
      mousedownCoords: origin,
      mouseLastCoords: origin,
      worldToCanvasCoords: (p: typeof origin) => p,
      canvasToWorldCoords: (p: typeof origin) => p,
      lastGearAt: -Infinity,
      chainTravel: 0,
    });
    const move = (x: number, tip = x) => {
      ui.getHoveringOverCoords = () => ({ x: tip, y: 0 });
      view.onMouseMove({ x, y: 0 });
    };
    return { ui, view, move };
  }
  it("follows pointer speed even when the target snaps, with no catch-up at rest", () => {
    const now = vi.spyOn(performance, "now").mockReturnValue(0);
    try {
      const { ui, move } = drag();
      move(2);
      move(18, 0);
      expect(ui.playGearSound).not.toHaveBeenCalled();
      move(24);
      now.mockReturnValue(100);
      move(32, 200);
      expect(ui.playGearSound).toHaveBeenCalledTimes(1);
      now.mockReturnValue(160);
      move(40, 200);
      expect(ui.playGearSound).toHaveBeenLastCalledWith(100);
      now.mockReturnValue(180);
      move(60);
      expect(ui.playGearSound).toHaveBeenCalledTimes(2);
      now.mockReturnValue(200);
      move(80);
      expect(ui.playGearSound).toHaveBeenLastCalledWith(1000);
      now.mockReturnValue(350);
      move(80, 400);
      expect(ui.playGearSound).toHaveBeenCalledTimes(3);
    } finally {
      now.mockRestore();
    }
  });
  it("does not tick on pan, special targeting, release or pointer cancellation", () => {
    const { ui, view, move } = drag();
    ui.canLaunchFrom = () => false;
    view.isPanning = true;
    Object.assign(view, { pan: vi.fn() });
    move(33);
    ui.canLaunchFrom = () => true;
    ui.getIsChoosingTargetPlanet = () => true;
    move(55);
    ui.getIsChoosingTargetPlanet = () => false;
    view.onMouseUp({ x: 55, y: 0 });
    move(90);
    view.mousedownCoords = { x: 0, y: 0 };
    view.onMouseOut();
    move(117);
    expect(ui.playGearSound).not.toHaveBeenCalled();
  });
});
