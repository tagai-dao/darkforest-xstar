import type { Renderer } from "../Renderer";
import { WebGLManager } from "./WebGLManager";

export class GameGLManager extends WebGLManager {
  renderer: Renderer;
  declare gl: WebGL2RenderingContext; //TODO handle declare

  constructor(engine: Renderer, glCanvas: HTMLCanvasElement) {
    super(glCanvas, { stencil: true });
    const { gl } = this;

    this.renderer = engine;

    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(
      gl.SRC_ALPHA,
      gl.ONE_MINUS_SRC_ALPHA,
      gl.ONE,
      gl.ONE_MINUS_SRC_ALPHA,
    );
  }

  // Input, camera, text and overlay positions stay in CSS pixels. Only the GPU
  // buffer scales with the display. Bound fill cost on dense mobile screens.
  pixelRatio = 1;

  public prepareFrame(
    width: number,
    height: number,
    deviceScale: number,
    fast: boolean,
  ) {
    if (width <= 0 || height <= 0) return;
    const scale = fast
      ? 1
      : Math.max(
          1,
          Math.min(deviceScale, 2, Math.sqrt(4200000 / (width * height))),
        );
    const w = Math.round(width * scale);
    const h = Math.round(height * scale);
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    this.pixelRatio = w / width;
    this.setProjectionMatrix(width, height);
  }

  public clear() {
    const { gl } = this;
    super.clear(
      gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT,
    );
  }
}
