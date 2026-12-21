import { expect, it, vi } from "vitest";
import { Overlay2DRenderer } from "./Overlay2DRenderer";
import type { Renderer } from "./Renderer";

function overlay() {
  const canvas = {
    getContext: () => ({ clearRect: vi.fn() }),
  } as unknown as HTMLCanvasElement;
  return new Overlay2DRenderer({} as Renderer, canvas);
}

it("draws flight overlays above planets with the bomb marker and timer last", () => {
  const layer = overlay();
  const order: string[] = [];
  layer.queueFlight(() => order.push("bomb"), "bomb");
  layer.queueFlight(() => order.push("ship"));
  layer.queueFlight(() => order.push("route"), "route");
  order.push("planet");
  layer.flushFlights();
  layer.flushFlights();
  expect(order).toEqual(["planet", "route", "ship", "bomb"]);
});
it("does not leave stale markers when a frame was interrupted", () => {
  const layer = overlay();
  const stale = vi.fn();
  layer.queueFlight(stale, "route");
  layer.queueFlight(stale);
  layer.queueFlight(stale, "bomb");
  layer.clear();
  layer.flushFlights();
  expect(stale).not.toHaveBeenCalled();
});
