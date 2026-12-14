import { mat4 } from "gl-matrix";
import { expect, it } from "vitest";

import { GameGLManager } from "./GameGLManager";

function camera() {
  return Object.assign(Object.create(GameGLManager.prototype), {
    projectionMatrix: mat4.create(),
    canvas: { width: 800, height: 500 },
  }) as GameGLManager;
}

it("keeps world and input coordinates in logical pixels at Retina resolution", () => {
  const gl = camera();
  gl.prepareFrame(800, 500, 1, false);
  const normal = Array.from(gl.projectionMatrix);
  gl.prepareFrame(800, 500, 2, false);
  expect(gl.canvas.width).toBe(1600);
  expect(gl.canvas.height).toBe(1000);
  expect(Array.from(gl.projectionMatrix)).toEqual(normal);
  gl.prepareFrame(390, 844, 3, false);
  expect(gl.canvas.width).toBe(780);
  expect(gl.canvas.height).toBe(1688);
  expect(gl.projectionMatrix[0]).toBeCloseTo(2 / 390, 7);
  expect(gl.projectionMatrix[5]).toBeCloseTo(-2 / 844, 7);
});
it("limits extra pixels on large screens and respects performance mode", () => {
  const gl = camera();
  gl.prepareFrame(1920, 1200, 2, false);
  expect(gl.canvas.width * gl.canvas.height).toBeLessThan(4210000);
  gl.prepareFrame(1920, 1200, 2, true);
  expect(gl.pixelRatio).toBe(1);
  expect(gl.canvas.width).toBe(1920);
  gl.prepareFrame(3840, 2160, 1, false);
  expect(gl.canvas.width).toBe(3840);
});
