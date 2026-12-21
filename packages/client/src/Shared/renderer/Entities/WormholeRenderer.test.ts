import {
  type Link,
  type ArtifactId,
  ArtifactStatus,
  ArtifactType,
} from "@df/types";
import { expect, it, vi } from "vitest";

import { WormholeOpenings, openingProgress } from "./WormholeOpening";
import { LinkRenderer } from "./LinkRenderer";
import { WormholeRenderer } from "./WormholeRenderer";

const id = "0005" as ArtifactId;
const start = { x: -60, y: 25 };
const end = { x: 460, y: 25 };

function ribbon() {
  const vertex = vi.fn(),
    link = vi.fn();
  const view = {
    worldToCanvasDist: (r: number) => r,
    worldToCanvasCoords: (p: typeof start) => p,
    viewportWidth: 400,
    viewportHeight: 200,
  };
  const renderer: WormholeRenderer = Object.assign(
    Object.create(WormholeRenderer.prototype),
    {
      manager: { renderer: { getViewport: () => view } },
      verts: 0,
      attribManagers: {
        anchors: { setVertex: vi.fn() },
        vertex: { setVertex: vertex },
        link: { setVertex: link },
      },
    },
  );
  return { renderer, vertex, link, view };
}
it("retains a crossing link with both ends outside, following zoom and pan", () => {
  const { renderer, vertex, link, view } = ribbon();
  renderer.queue(start, end, id, true, false, 12, 14);
  expect(renderer.verts).toBe(6);
  const phase = link.mock.calls[0][0][1];
  expect(link.mock.calls[0][0]).toEqual([520, phase, 0, 1]);
  expect(vertex.mock.calls[0][0][0]).toBe(-60);
  view.worldToCanvasCoords = (p) => ({ x: p.x / 2 + 50, y: p.y / 2 + 8 });
  renderer.queue(start, end, id, false, true, 12, 14);
  expect(renderer.verts).toBe(12);
  expect(vertex.mock.calls[6][0][0]).toBe(20);
  expect(vertex.mock.calls[11][0][0]).toBe(280);
  expect(link.mock.calls[11][0]).toEqual([260, phase, 1, -1]);
});
it("culls collapsed and distant links without dropping arcs near the edge", () => {
  const { renderer } = ribbon();
  renderer.queue(start, start, id, true, false, 12, 14);
  renderer.queue(
    { x: 20, y: 400 },
    { x: 300, y: 400 },
    id,
    true,
    false,
    12,
    14,
  );
  expect(renderer.verts).toBe(0);
  renderer.queue(
    { x: 20, y: 211 },
    { x: 300, y: 211 },
    id,
    true,
    false,
    12,
    14,
  );
  expect(renderer.verts).toBe(6);
});
it("routes pending and confirmed wormholes to the animated pass only, retaining other link types", () => {
  const queue = vi.fn(),
    line = vi.fn();
  const context = {
    getUnconfirmedLinkActivations: () => [
      { intent: { locationId: "a", linkTo: "b", artifactId: "pending" } },
    ],
    getLinks: () =>
      [id, "ice"].map((artifactId) => ({ from: "a", to: "b", artifactId })),
    getLocationOfPlanet: (p: string) => ({ coords: p === "a" ? start : end }),
    getPlanetWithId: () => ({ planetLevel: 4 }),
    getRadiusOfPlanetLevel: () => 12,
    getArtifactWithId: (key: string) => ({
      status: ArtifactStatus.Active,
      artifactType:
        key === "ice" ? ArtifactType.IceLink : ArtifactType.Wormhole,
    }),
    getHoveringOverArtifactId: () => id,
  };
  const manager: LinkRenderer = Object.assign(
    Object.create(LinkRenderer.prototype),
    {
      wormholes: { queue },
      renderer: { context, lineRenderer: { queueLineWorld: line } },
    },
  );
  manager.queueLinks();
  expect(queue.mock.calls).toEqual([
    [start, end, "pending", false, false, 12, 12, undefined],
    [start, end, id, true, true, 12, 12, undefined],
  ]);
  expect(line).toHaveBeenCalledTimes(1);
});

it("reveals the full arc from the launch planet to the destination in order", () => {
  expect(openingProgress(0)).toBe(0);
  expect(openingProgress(0.32)).toBe(0);
  expect(openingProgress(1.27)).toBeCloseTo(0.5);
  expect(openingProgress(2.23)).toBe(1);
});
it("skips existing links, follows a new connection once and resets on disconnect", () => {
  const times = new WormholeOpenings();
  const link = { artifactId: id, from: "a", to: "b" } as Link;
  const frame = (ms: number, tick: number, enabled = true) => {
    times.begin();
    const elapsed = times.observe(link, tick, ms, () => enabled);
    times.end();
    return elapsed;
  };
  expect(frame(0, 1)).toBeUndefined();
  expect(frame(100, 1)).toBeUndefined();
  expect(frame(200, 2)).toBe(0);
  expect(frame(1400, 2)).toBe(1.2);
  expect(frame(3301, 2)).toBeUndefined();
  expect(frame(4000, 2)).toBeUndefined();
  times.begin();
  times.end();
  expect(frame(5200, 2)).toBe(0);
  expect(frame(5600, 3, false)).toBeUndefined();
  expect(frame(5700, 3, true)).toBeUndefined();
});
