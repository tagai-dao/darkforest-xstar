import { artifactThumbnail } from "@df/gamelogic";
import {
  type Artifact,
  ArtifactRarity,
  ArtifactType,
  type WorldCoords,
} from "@df/types";
import { afterEach, expect, it, vi } from "vitest";

import { PlanetRenderManager } from "./Entities/PlanetRenderManager";
import { Overlay2DRenderer } from "./Overlay2DRenderer";
import type { Renderer } from "./Renderer";

afterEach(() => vi.unstubAllGlobals());

it("uses chain indices and handles old type-only records without confusing type 1 with index 1", () => {
  for (const [artifactType, index] of [
    [ArtifactType.Bomb, 1],
    [ArtifactType.BloomFilter, 4],
    [ArtifactType.Wormhole, 5],
    [ArtifactType.PhotoidCannon, 6],
  ] as const) {
    const url = "/df_ares_artifact_icons/relic-" + index + ".png";
    expect(artifactThumbnail({ artifactType })).toBe(url);
    expect(
      artifactThumbnail({
        artifactIndex: index,
        artifactType: ArtifactType.Unknown,
      }),
    ).toBe(url);
  }
  expect(
    artifactThumbnail({ artifactType: ArtifactType.Monolith }),
  ).toBeUndefined();
  expect(
    artifactThumbnail({ artifactType: ArtifactType.Avatar }),
  ).toBeUndefined();
});

it("reuses a single image per model and respects pending transfers and camera fade", () => {
  const images: { src: string; complete: boolean; naturalWidth: number }[] = [];
  vi.stubGlobal(
    "Image",
    class {
      src = "";
      complete = false;
      naturalWidth = 0;
      constructor() {
        images.push(this);
      }
    },
  );
  const ctx = {
    globalAlpha: 1,
    drawImage: vi.fn(),
    translate: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
  };
  const overlay = new Overlay2DRenderer(
    {} as Renderer,
    { getContext: () => ctx } as unknown as HTMLCanvasElement,
  );
  const relic = {
    artifactIndex: 5,
    artifactType: ArtifactType.Wormhole,
    rarity: ArtifactRarity.Common,
    transactions: { hasTransaction: () => true },
  } as unknown as Artifact;
  const draw = () =>
    overlay.drawArtifactAroundPlanet(relic, { x: 40, y: 50 }, 30, 128);
  expect(draw()).toBe(true);
  expect(ctx.drawImage).not.toHaveBeenCalled();
  Object.assign(images[0], { complete: true, naturalWidth: 256 });
  expect(draw()).toBe(true);
  expect(ctx.drawImage).toHaveBeenCalledWith(images[0], -15, -15, 30, 30);
  expect(ctx.globalAlpha).toBeCloseTo(64 / 255);
  expect(images).toHaveLength(1);
  images[0].naturalWidth = 0;
  expect(draw()).toBe(false);
});

it("keeps up to eight portraits apart, outside the planet ring and clear of the label column", () => {
  const center = { x: 223, y: 188 };
  const draw = vi.fn<
    (artifact: Artifact, pos: WorldCoords, size: number) => boolean
  >(() => true);
  const renderer = {
    getViewport: () => ({
      worldToCanvasCoords: () => center,
      worldToCanvasDist: (r: number) => r,
    }),
    overlay2dRenderer: { drawArtifactAroundPlanet: draw },
    spriteRenderer: { queueArtifactWorld: vi.fn() },
  };
  const manager = Object.assign(Object.create(PlanetRenderManager.prototype), {
    renderer,
  });
  for (const r of [5, 6, 8, 9, 12, 22, 36, 55, 100, 250]) {
    for (let count = 1; count <= 8; count++) {
      draw.mockClear();
      const artifacts = Array.from({ length: count }, () => ({
        artifactIndex: 5,
        artifactType: ArtifactType.Wormhole,
      }));
      manager.queueArtifactsAroundPlanet(
        { planetLevel: 2 },
        artifacts,
        {},
        r,
        3210,
        255,
      );
      expect(draw).toHaveBeenCalledTimes(count);
      const points: WorldCoords[] = [];
      for (const [, pos, size] of draw.mock.calls) {
        const dx = Math.abs(pos.x - center.x),
          dy = Math.abs(pos.y - center.y);
        expect(Math.hypot(dx, dy) - size / 2).toBeGreaterThan(1.1 * r);
        expect(dx - size / 2 > 20 || dy + size / 2 <= 1.1 * r).toBe(true);
        for (const p of points)
          expect(Math.hypot(pos.x - p.x, pos.y - p.y)).toBeGreaterThan(size);
        points.push(pos);
      }
    }
  }
  expect(renderer.spriteRenderer.queueArtifactWorld).not.toHaveBeenCalled();
});
