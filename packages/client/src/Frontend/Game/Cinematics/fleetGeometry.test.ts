import { expect, it } from "vitest";
import { fleetGeometry } from "./fleetGeometry";
it("keeps attack trails and blast rings outside large planets at different zoom levels", () => {
  for (const pixels of [16, 37, 64, 128, 250, 350]) {
    const hit = fleetGeometry(pixels, false, false, 720);
    const kill = fleetGeometry(pixels, false, true, 720);
    expect(hit.radius).toBeGreaterThanOrEqual(pixels);
    expect(kill.radius).toEqual(hit.radius);
    expect(hit.size / 2).toBeGreaterThan(hit.radius * 1.76 + 97);
    expect(kill.size / 2).toBeGreaterThan(kill.radius + 201);
  }
});
it("keeps support unchanged and limits extremes to the viewport", () => {
  expect(fleetGeometry(100, false, false, 720).radius).toBe(100);
  expect(fleetGeometry(100, true, false, 720)).toEqual({
    radius: 37,
    size: 160,
  });
  expect(fleetGeometry(1, false, false, 720).radius).toBe(26);
  expect(fleetGeometry(10000, false, false, 720).radius).toBe(360);
});
