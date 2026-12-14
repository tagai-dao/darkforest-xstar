import type { CanvasCoords, RGBVec, UnminedRendererType } from "@df/types";
import { RendererType, RenderZIndex } from "@df/types";

import { EngineUtils } from "../EngineUtils";
import { UNMINED_PROGRAM_DEFINITION } from "../Programs/UnminedProgram";
import type { GameGLManager } from "../WebGL/GameGLManager";
import { GenericRenderer } from "../WebGL/GenericRenderer";

export class UnminedRenderer
  extends GenericRenderer<typeof UNMINED_PROGRAM_DEFINITION, GameGLManager>
  implements UnminedRendererType
{
  quad3Buffer: number[];
  quad2Buffer: number[];
  rendererType = RendererType.Unmined;
  private readonly skyUnit: number;
  private readonly sky: WebGLTexture | null;
  private requested = false;

  constructor(manager: GameGLManager) {
    super(manager, UNMINED_PROGRAM_DEFINITION);
    const { gl } = manager;
    this.skyUnit = manager.getTexIdx();
    this.sky = gl.createTexture();
    this.bindSky();
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([6, 10, 24, 255]),
    );
    this.quad3Buffer = EngineUtils.makeEmptyQuad();
    this.quad2Buffer = EngineUtils.makeEmptyQuadVec2();
  }

  private bindSky() {
    const { gl } = this.manager;
    gl.activeTexture(gl.TEXTURE0 + this.skyUnit);
    gl.bindTexture(gl.TEXTURE_2D, this.sky);
  }

  private loadSky() {
    this.requested = true;
    const { gl, canvas } = this.manager;
    const high =
      gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096 &&
      (canvas.width > 2048 || (canvas.width > 1350 && canvas.height > 1152));
    const image = new Image();
    image.onload = () => {
      if (gl.isContextLost()) return;
      this.bindSky();
      this.manager.uploadTexture(image, false, false);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MIN_FILTER,
        gl.LINEAR_MIPMAP_LINEAR,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    };
    image.onerror = () => {
      image.onerror = null;
      if (high) image.src = "/cosmos-2048.webp";
    };
    image.src = high ? "/cosmos-4096.webp" : "/cosmos-2048.webp";
  }

  public queueRect(
    { x, y }: CanvasCoords,
    width: number,
    height: number,
    color: RGBVec = [255, 0, 0],
    zIdx: number = RenderZIndex.DEFAULT,
  ): void {
    const {
      position: posA,
      rectPos: rectPosA,
      color: colorA,
    } = this.attribManagers;
    const { x1, y1 } = { x1: x, y1: y };
    const { x2, y2 } = { x2: x + width, y2: y + height };

    EngineUtils.makeQuadBuffered(this.quad3Buffer, x1, y1, x2, y2, zIdx);
    posA.setVertex(this.quad3Buffer, this.verts);
    const viewport = this.manager.renderer.getViewport();
    const a = viewport.canvasToWorldCoords({ x: x1, y: y1 });
    const b = viewport.canvasToWorldCoords({ x: x2, y: y2 });
    EngineUtils.makeQuadVec2Buffered(this.quad2Buffer, a.x, a.y, b.x, b.y);
    rectPosA.setVertex(this.quad2Buffer, this.verts);

    for (let i = 0; i < 6; i++) {
      colorA.setVertex(color, this.verts + i);
    }

    this.verts += 6;
  }

  public setUniforms() {
    this.uniformSetters.matrix(this.manager.projectionMatrix);

    const time = EngineUtils.getNow();
    this.uniformSetters.time(time);

    const viewport = this.manager.renderer.getViewport();
    this.uniformSetters.worldPerPixel(viewport.scale);
    if (!this.requested) this.loadSky();
    this.bindSky();
    this.uniformSetters.sky(this.skyUnit);
    const { x, y } = viewport.centerWorldCoords;
    this.uniformSetters.skyWindow([
      ((viewport.viewportWidth / viewport.viewportHeight) * 9) / 16,
      0.027 * Math.tanh(x / 55000),
      -0.027 * Math.tanh(y / 55000),
    ]);
  }
}
