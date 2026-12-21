import { ArtifactStatus } from "@df/types";
import { it, expect, vi } from "vitest";
import { drawChargingCannon } from "./CannonCharge";
import { artifactChargeProgress } from "./artifactChargeProgress";
import { drawChargingBomb } from "@frontend/Game/Cinematics/pinkBombEffect";
import { cannonRoute } from "./CannonRoute";
import type { Renderer } from "./Renderer";

const charging = {
  artifactIndex: 6,
  chargeTick: 50,
  charge: 14400,
  status: ArtifactStatus.Charging,
};
it.each([1, 6])(
  "uses ticks for the full charge of artifact %i, including re-entry and cancellation",
  (artifactIndex) => {
    const item = { ...charging, artifactIndex };
    expect(artifactChargeProgress(item, 50)).toBe(0);
    expect(artifactChargeProgress(item, 7250)).toBe(0.5);
    expect(artifactChargeProgress(item, 14449)).toBeCloseTo(1);
    expect(artifactChargeProgress(item, 14450)).toBeUndefined();
    for (const status of [
      ArtifactStatus.Default,
      ArtifactStatus.Ready,
      ArtifactStatus.Cooldown,
      ArtifactStatus.Broken,
    ])
      expect(artifactChargeProgress({ ...item, status }, 7250)).toBeUndefined();
    expect(
      artifactChargeProgress({ ...item, artifactIndex: 5 }, 7250),
    ).toBeUndefined();
  },
);
const brush = () => ({
  save: vi.fn(),
  restore: vi.fn(),
  translate: vi.fn(),
  rotate: vi.fn(),
  beginPath: vi.fn(),
  arc: vi.fn(),
  ellipse: vi.fn(),
  lineTo: vi.fn(),
  moveTo: vi.fn(),
  stroke: vi.fn(),
  fillRect: vi.fn(),
  setLineDash: vi.fn(),
  createRadialGradient: () => ({ addColorStop: vi.fn() }),
});
it.each([drawChargingCannon, drawChargingBomb])(
  "animates %s beyond the introductory sound",
  (render) => {
    const draw = (time: number) => {
      const c = brush();
      render(
        c as unknown as CanvasRenderingContext2D,
        { x: 10, y: 20 },
        40,
        time,
        0.5,
        false,
      );
      return { arc: c.arc.mock.calls, lines: c.lineTo.mock.calls };
    };
    const a = draw(4),
      b = draw(7);
    expect(a.arc[1]).toEqual(b.arc[1]);
    expect(a.lines).not.toEqual(b.lines);
  },
);
it("renders independent accelerator rings for preview, transit and short-flight residue", () => {
  const c = brush();
  const renderer = {
    overlay2dRenderer: {
      ctx: c,
      queueFlight: (draw: () => void, layer: string) => {
        expect(layer).toBe("route");
        draw();
      },
    },
    context: { getIsHighPerfMode: () => false },
    getViewport: () => ({
      worldToCanvasCoords: (a: unknown) => a,
      viewportWidth: 800,
      viewportHeight: 500,
    }),
  } as unknown as Renderer;
  for (const phase of ["aim", "flight", "wake"] as const) {
    c.ellipse.mockClear();
    cannonRoute(
      renderer,
      { x: 80, y: 10 },
      { x: 700, y: 280 },
      [90, 130, 255, 255],
      0,
      phase,
    );
    expect(c.ellipse).toHaveBeenCalled();
  }
});
