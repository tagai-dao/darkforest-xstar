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

  xRad: "v_xRad",
  yRad: "v_yRad",
  delTheta: "v_delTheta",
};

export const RING_PROGRAM_DEFINITION = {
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
      dim: 3,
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

    out float ${v.xRad};
    out float ${v.yRad};
    out float ${v.delTheta};

    void main() {
      gl_Position = ${u.matrix} * ${a.position};
      ${v.color} = ${a.color};
      ${v.rectPos} = ${a.rectPos};

      ${v.xRad} = ${a.props}.x;
      ${v.yRad} = ${a.props}.y;
      ${v.delTheta} = ${a.props}.z;
    }
  `,
  fragmentShader: glsl`
    ${ShaderMixins.PI}

    precision highp float;
    out vec4 outColor;

    uniform float ${u.now};

    in vec4 ${v.color};
    in vec2 ${v.rectPos};

    in float ${v.xRad};
    in float ${v.yRad};
    in float ${v.delTheta};

    void main() {
      vec2 orbit = ${v.rectPos} / vec2(${v.xRad}, ${v.yRad});
      float r = length(orbit);
      float aa = min(.16, fwidth(r) * .65);
      float distance = abs(r - 1.);
      if (distance > .17 + aa) discard;
      float angle = atan(orbit.y, orbit.x) - ${u.now} * ${v.delTheta};
      float beam = pow(max(0.,cos(angle * 2.)),12.);
      float gaps = smoothstep(-.86,-.68,sin(angle * 8.));
      float band = 1. - smoothstep(.02, .065 + aa, distance);
      float rail = 1. - smoothstep(.005,.018 + aa,abs(distance - .12));
      float alpha = max(band * (.4 + .55 * gaps), rail * .54);
      vec3 glow = mix(${v.color}.rgb, vec3(1.), .22 * band + .57 * beam);
      outColor = vec4(glow, alpha);
    }
  `,
};

export type RingProps = [number, number, number];

// xRad, yRad, delTheta
export const propsFromIdx = (idx: number): RingProps => [
  1.7 + 0.7 * idx,
  0.3 + 0.25 * idx,
  1.2 * 0.45 ** idx,
];
