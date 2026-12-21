import { expect, it, vi } from "vitest";
import { drawBrackets, drawFocusedValues, obscuresFocus } from "./planetFocus";

it("reserves the planet, resource stack and energy preview but leaves distant labels alone", () => {
  const area = { x: 500, y: 300, radius: 110, rows: 3 };
  expect(obscuresFocus(area, 575, 295, 40)).toBe(true);
  expect(obscuresFocus(area, 535, 124, 40)).toBe(true);
  expect(obscuresFocus(area, 502, 445, 40)).toBe(true);
  expect(obscuresFocus(area, 700, 310, 40)).toBe(false);
});

function canvas() {
  return {
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    translate: vi.fn(),
    measureText: () => ({ width: 50 }),
    strokeText: vi.fn(),
    fillText: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
}
it.each([true, false])(
  "draws four outlined corner brackets at minimum zoom, selected=%s",
  (selected) => {
    const ctx = canvas();
    drawBrackets(ctx, { x: 0, y: 0 }, 1, selected);
    expect(ctx.moveTo).toHaveBeenCalledTimes(4);
    expect(ctx.lineTo).toHaveBeenCalledTimes(8);
    expect(ctx.stroke).toHaveBeenCalledTimes(2);
    expect(ctx.lineWidth).toBeGreaterThanOrEqual(3);
  },
);
it("prioritizes hovered numbers when two labels overlap and preserves separate rows", () => {
  const ctx = canvas();
  const base = {
    x: 100,
    y: 100,
    color: [255, 221, 48, 2] as [number, number, number, number],
    hover: false,
  };
  drawFocusedValues(ctx, [
    { ...base, text: "12K" },
    { ...base, text: "3K", x: 101, hover: true },
    { ...base, text: "1K", y: 122 },
  ]);
  expect(ctx.fillText).toHaveBeenCalledTimes(2);
  expect(ctx.fillText).toHaveBeenCalledWith("3K", 101, 100);
  expect(ctx.strokeText).toHaveBeenCalledWith("1K", 100, 122);
});
