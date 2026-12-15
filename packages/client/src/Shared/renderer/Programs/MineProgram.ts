import { AttribType, UniformType } from "@df/types";

import { glsl } from "../EngineUtils";
import { ShaderMixins } from "../WebGL/ShaderMixins";
import { stellarSkin } from "./StellarSkin";

const a = {
  position: "a_position",
  color: "a_color",
  radius: "a_radius",
  seed: "a_seed",
  offset: "a_offset",
};
const u = {
  matrix: "u_matrix", // matrix to convert from screen coords to clipspace
  now: "u_now",
};
const v = {
  color: "v_color",
  darken: "v_darken",
  seed: "v_seed",
};

export const MINE_PROGRAM_DEFINITION = {
  uniforms: {
    pixelRatio: { name: "u_pixelRatio", type: UniformType.Float },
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
    color: {
      dim: 3,
      type: AttribType.UByte,
      normalize: true,
      name: a.color,
    },
    radius: {
      dim: 1,
      type: AttribType.Float,
      normalize: false,
      name: a.radius,
    },
    seed: {
      dim: 1,
      type: AttribType.Float,
      normalize: false,
      name: a.seed,
    },
    offset: {
      dim: 4,
      type: AttribType.Float,
      normalize: false,
      name: a.offset,
    },
  },
  vertexShader: glsl`
    in vec4 ${a.position};
    in vec4 ${a.color};
    in float ${a.radius};
    in float ${a.seed};
    in vec4 ${a.offset};
    flat out float biome;
    flat out float oreWeight;
  
    uniform float u_pixelRatio;
    uniform mat4 ${u.matrix};
    uniform float ${u.now};
  
    out vec4 ${v.color};
    out float ${v.darken}; // between 0 and 1
    out float ${v.seed};
  
    ${ShaderMixins.mod2pi}
  
    void main() {
      biome = ${a.offset}.w;
      float radius = ${a.radius} * ${a.offset}.y;
      float orbit = ${a.offset}.z;
  
      oreWeight = orbit < .5 ? 1. : 0.;
      float theta = mod2pi(${u.now} * (.32/max(.33,orbit)) + ${a.offset}.x);
  
      // these are all in screen coords
      float dX = orbit * ${a.radius} * cos(theta);
      float dY = orbit * ${a.radius} * (.62*sin(theta) + (orbit-.68)*cos(theta));
      float dZ = -0.009 * sin(theta);
  
      vec4 dVec = vec4(dX, dY, dZ, 0.0);
      vec4 realPos = ${a.position} + dVec;
  
      gl_Position = ${u.matrix} * realPos;
      ${v.color} = ${a.color};
  
      float delRad = 1.0 + 0.3 * sin(theta);
      ${v.darken} = 0.85 + 0.15 * sin(theta);
      gl_PointSize = 2.0 * radius * delRad * u_pixelRatio;
  
      ${v.seed} = mod(${a.seed}, 997.);
    }
  `,
  fragmentShader: glsl`
    precision highp float;
    out vec4 outColor;
    ${stellarSkin}
  
    uniform float ${u.now};
  
    in vec4 ${v.color};
    flat in float biome;
    flat in float oreWeight;
    in float ${v.darken};
    in float ${v.seed};
  
    ${ShaderMixins.perlin3}
    ${ShaderMixins.rock}

    void main() {
      vec2 xy = 2. * gl_PointCoord - 1.;
      float detail=1.-smoothstep(.065,.19,fwidth(xy.x));
      vec4 surface;
      outColor = rock(xy, ${v.seed}, ${u.now}, ${v.color}.rgb, ${v.darken},surface);
      Skin skin = skinAt(biome,surface.xy*.73 + surface.z*.28 + surface.w*.11 + fract(${v.seed}*.73));
      float light=dot(outColor.rgb,vec3(.3,.5,.2));
      vec3 ore = mix(skin.base,skin.edge,detail*skin.vein*.54);
      outColor.rgb=mix(outColor.rgb,ore*(.08+1.56*light),.64-.46*oreWeight)+skin.edge*detail*skin.vein*.065;
    }
  `,
};
