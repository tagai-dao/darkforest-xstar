import { AttribType, UniformType } from "@df/types";

import { glsl } from "../EngineUtils";
import { ShaderMixins } from "../WebGL/ShaderMixins";

const a = {
  position: "a_position",
  color: "a_color",
  rectPos: "a_rectPos",
  props: "a_props",
};
const u = {
  matrix: "u_matrix", // matrix to convert from screen coords to clipspace
  now: "u_now",
};
const v = {
  color: "v_color",
  rectPos: "v_rectPos",
  astRad: "v_astRad",
  num: "v_num",
  xRad: "v_xRad",
  yRad: "v_yRad",
  perturb: "v_perturb",
};

export const BELT_PROGRAM_DEFINITION = {
  uniforms: {
    matrix: { name: u.matrix, type: UniformType.Mat4 },
    now: { name: u.now, type: UniformType.Float },
  },
  attribs: {
    position: {
      dim: 3,
      type: AttribType.Float,
      normalize: false,
      name: a.position,
    },
    rectPos: {
      dim: 2,
      type: AttribType.Float,
      normalize: false,
      name: a.rectPos,
    },
    color: {
      dim: 3,
      type: AttribType.UByte,
      normalize: true,
      name: a.color,
    },
    props: {
      dim: 4,
      type: AttribType.Float,
      normalize: false,
      name: a.props,
    },
  },
  vertexShader: glsl`
    in vec4 ${a.position};
    in vec4 ${a.color};
    in vec2 ${a.rectPos};
    in vec4 ${a.props};

    uniform mat4 ${u.matrix};

    out vec4 ${v.color};
    out vec2 ${v.rectPos};

    out float ${v.num};
    out float ${v.xRad};
    out float ${v.yRad};
    out float ${v.astRad};
    out float ${v.perturb};

    void main() {
      gl_Position = ${u.matrix} * ${a.position};
      ${v.color} = ${a.color};
      ${v.rectPos} = ${a.rectPos};

      ${v.num} = ${a.props}.x;
      ${v.xRad} = ${a.props}.y;
      ${v.yRad} = ${a.props}.z;
      ${v.astRad} = ${a.props}.w;
      ${v.perturb} = ${a.props}.x > 10. ? 1. : 0.;
    }
  `,
  fragmentShader: glsl`
    ${ShaderMixins.PI}

    precision highp float;
    out vec4 outColor;

    uniform float ${u.now};

    in vec4 ${v.color};
    in vec2 ${v.rectPos};

    in float ${v.num};
    in float ${v.xRad};
    in float ${v.yRad};
    in float ${v.perturb};
    in float ${v.astRad};

    void main() {
      vec2 p = ${v.rectPos} / vec2(${v.xRad}, ${v.yRad});
      float r = length(p);
      if (abs(r - 1.) > .25) discard;
      float a = atan(p.y,p.x) / (2.*PI) + .5;
      float t = a - ${u.now} * .06;
      float id = floor(t * ${v.num});
      float seed = fract(sin(id*39.24)*556.1);
      float d = length(vec2((r-1.) + (seed-.5)*.22, (fract(t*${v.num})-.5)*.13));
      float aa = max(.005, fwidth(r)*.45);
      float pebble = 1. - smoothstep(.0, aa + .008 + seed*.022, d);
      float line = .11 * (1. - smoothstep(.0, aa+.009, abs(r-1.)));
      float alpha = (line + pebble) * (.6 - p.y*.36);
      if (alpha < .025) discard;
      outColor = vec4(${v.color}.rgb*vec3(.7,.81,1.),alpha);
    }
  `,
};

export type BeltProps = [number, number, number, number];

// num, xRad, yRad,
export const propsFromIdx = (idx: number): BeltProps => [
  50 + 10 * idx,
  1.27 + 0.7 * idx,
  0.57 + 0.25 * idx,
  0.05,
];
