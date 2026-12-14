import { AttribType, UniformType } from "@df/types";

import { glsl } from "../EngineUtils";
import { ShaderMixins } from "../WebGL/ShaderMixins";

const a = {
  position: "a_position",
  rectPos: "a_rectPos", // note that this is [+x, +y] to the upper-right
  color: "a_color",
  inColor1: "a_inColor1",
  inColor2: "a_inColor2",
  inColor3: "a_inColor3",
};
const u = {
  matrix: "u_matrix", // matrix to convert from world coords to clipspace
  time: "u_time",
};
const v = {
  color: "v_color",
  rectPos: "v_rectPos",
  inColor1: "v_inColor1",
  inColor2: "v_inColor2",
  inColor3: "v_inColor3",
};

export const SPACETIMERIP_PROGRAM_DEFINITION = {
  uniforms: {
    matrix: { name: u.matrix, type: UniformType.Mat4 },
    time: { name: u.time, type: UniformType.Float },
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
    inColor1: {
      dim: 3,
      type: AttribType.UByte,
      normalize: true,
      name: a.inColor1,
    },
    inColor2: {
      dim: 3,
      type: AttribType.UByte,
      normalize: true,
      name: a.inColor2,
    },
    inColor3: {
      dim: 3,
      type: AttribType.UByte,
      normalize: true,
      name: a.inColor3,
    },
  },
  vertexShader: glsl`
    in vec4 ${a.position};
    in vec4 ${a.color};
    in vec2 ${a.rectPos};

    in vec4 ${a.inColor1};
    in vec4 ${a.inColor2};
    in vec4 ${a.inColor3};  

    uniform mat4 ${u.matrix};

    out vec4 ${v.color};
    out vec2 ${v.rectPos};

    out vec4 ${v.inColor1};
    out vec4 ${v.inColor2};
    out vec4 ${v.inColor3};  

    void main() {
      gl_Position = ${u.matrix} * ${a.position};

      
      ${v.color} = ${a.color};
      ${v.inColor1} = ${a.inColor1};
      ${v.inColor2} = ${a.inColor2};
      ${v.inColor3} = ${a.inColor3};

      ${v.rectPos} = ${a.rectPos};
    }
  `,
  fragmentShader: glsl`
    ${ShaderMixins.PI}

    precision highp float;

    in vec4 ${v.color};
    in vec2 ${v.rectPos};

    in vec4 ${v.inColor1};
    in vec4 ${v.inColor2};
    in vec4 ${v.inColor3};  

    uniform float ${u.time};

    out vec4 outColor;

    ${ShaderMixins.simplex4}
    void main() {
      vec2 p = ${v.rectPos};
      float r = length(p);
      if (r > 1.) discard;
      float theta = atan(p.y, p.x + .00001);
      float angle = theta + 5.8 * r - ${u.time} * 2.7;
      vec2 curl = r * vec2(cos(angle), sin(angle));
      float turbulence = snoise(vec4(curl * 4., ${u.time}, 0.));
      float arm = .5 + .5 * sin(3.*angle + turbulence * 2.);
      float dust = .5 + .5 * snoise(vec4(curl * 9., ${u.time}, 1.));
      float disk = (.2 + .8 * arm) * (.34 + .85 * dust);
      float lens = exp2(-abs(r - .405) * 23.);
      float edge = exp2(-abs(r - .39) * 94.);
      vec3 gas = mix(${v.inColor1}.rgb, ${v.inColor2}.rgb, arm);
      gas = mix(gas, ${v.inColor3}.rgb, dust * .66);
      vec3 accretion = gas * disk * 1.65 + vec3(.09,.2,.5) * dust;
      vec3 hole = vec3(.008,.008,.033) + .12 * ${v.color}.rgb;
      vec3 color = mix(hole, accretion, smoothstep(.38,.415,r));
      color += vec3(.36,.65,1.) * lens + vec3(1.,.94,.8) * edge;
      float alpha = 1. - smoothstep(.49, 1., r);
      outColor = vec4(color, alpha);
    }
  `,
};
