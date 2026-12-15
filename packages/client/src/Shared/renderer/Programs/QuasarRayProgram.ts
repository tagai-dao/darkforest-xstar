import { AttribType, UniformType } from "@df/types";

import { glsl } from "../EngineUtils";
import { ShaderMixins } from "../WebGL/ShaderMixins";
import { stellarSkin } from "./StellarSkin";

const a = {
  rank: "a_rank",
  position: "a_position",
  rectPos: "a_rectPos", // note that this is [+x, +y] to the upper-right
  color: "a_color",
};
const u = {
  matrix: "u_matrix", // matrix to convert from world coords to clipspace
  time: "u_time",
};
const v = {
  color: "v_color",
  rectPos: "v_rectPos",
};

export const QUASARRAY_PROGRAM_DEFINITION = {
  uniforms: {
    matrix: { name: u.matrix, type: UniformType.Mat4 },
    time: { name: u.time, type: UniformType.Float },
  },
  attribs: {
    rank: { dim: 2, type: AttribType.Float, normalize: false, name: a.rank },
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
  },
  vertexShader: glsl`
    in vec2 ${a.rank};
    flat out float biome;
    out float rank;
    in vec4 ${a.position};
    in vec4 ${a.color};
    in vec2 ${a.rectPos};

    uniform mat4 ${u.matrix};

    out vec4 ${v.color};
    out vec2 ${v.rectPos};

    void main() {
      rank = ${a.rank}.x;
      biome = ${a.rank}.y;
      gl_Position = ${u.matrix} * ${a.position};

      ${v.color} = ${a.color};
      ${v.rectPos} = ${a.rectPos};
    }
  `,
  fragmentShader: glsl`
    ${ShaderMixins.PI}

    precision highp float;

    in float rank;
    flat in float biome;
    in vec4 ${v.color};
    in vec2 ${v.rectPos};

    uniform float ${u.time};

    out vec4 outColor;
    ${stellarSkin}

    void main() {
      vec2 p = ${v.rectPos};
      float dist = abs(p.y)/(.55+.45*rank);
      float width = .037+.031*rank + (.052+.11*rank)*dist;
      float x = p.x / width;
      if(abs(x)>1.) discard;
      float shell = sqrt(max(0.,1.-x*x));
      float knots = .5+.5*cos(dist*37. - ${u.time}*18. + x*x*2.);
      float jet = exp2(-x*x*12.);
      Skin skin = skinAt(biome,vec2(x*.5,dist-${u.time}*.45));
      vec3 stream = mix(${v.color}.rgb,skin.base,.9);
      vec3 c = stream * (.53+.45*knots) + skin.edge*jet*(.8+.48*skin.vein);
      float twist = sin(dist*24.-${u.time}*11.);
      float braid = exp2(-abs(abs(x)-abs(twist)*.67)*14.);
      c += skin.edge*braid*rank*1.6;
      if(rank>.64) c+=skin.base*pow(knots,6.)*rank;
      outColor=vec4(c, shell*(.51+.39*knots+.28*jet)*(1.-smoothstep(.38,.99,dist)));
    }
  `,
};
