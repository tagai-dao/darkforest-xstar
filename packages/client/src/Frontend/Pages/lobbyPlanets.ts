import { ProgramUtils } from "@df/renderer/WebGL/ProgramUtils";

import fragment from "./lobbyPlanet.frag?raw";

const vertex = `#version 300 es
uniform vec2 viewport;
uniform vec3 body;
uniform float kind;
out vec2 point;

void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  point = corner * (kind == 0. ? vec2(2.15, 1.4) : vec2(1.4));
  vec2 screen = (body.xy + body.z * point) / viewport;
  gl_Position = vec4(screen * vec2(2.,-2.) + vec2(-1.,1.), 0., 1.);
}`;

export type Body = { x: number; y: number; radius: number; kind: number };

export function createPlanets(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
) {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    depth: false,
  });
  if (!gl) return;
  const program = ProgramUtils.programFromSources(gl, vertex, fragment);
  if (!program) return;
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const viewport = gl.getUniformLocation(program, "viewport");
  const time = gl.getUniformLocation(program, "time");
  const body = gl.getUniformLocation(program, "body");
  const kind = gl.getUniformLocation(program, "kind");
  return {
    draw(bodies: Body[], width: number, height: number, seconds: number) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(viewport, width, height);
      gl.uniform1f(time, seconds);
      for (const planet of bodies) {
        gl.uniform3f(body, planet.x, planet.y, planet.radius);
        gl.uniform1f(kind, planet.kind);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    },
    dispose() {
      gl.deleteTexture(texture);
      gl.deleteProgram(program);
    },
  };
}
