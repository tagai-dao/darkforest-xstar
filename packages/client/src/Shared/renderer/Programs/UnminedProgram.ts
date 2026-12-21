import { AttribType, UniformType } from "@df/types";

import { glsl } from "../EngineUtils";
import { ShaderMixins } from "../WebGL/ShaderMixins";

const a = {
  position: "a_position",
  color: "a_color",
  rectPos: "a_rectPos",
};
const u = {
  matrix: "u_matrix", // matrix to convert from world coords to clipspace
  viewportCenter: "u_viewportCenter",
  time: "u_time",
};
const v = {
  color: "v_color",
  rectPos: "v_rectPos",
};

export const UNMINED_PROGRAM_DEFINITION = {
  uniforms: {
    matrix: { name: u.matrix, type: UniformType.Mat4 },
    viewportCenter: { name: u.viewportCenter, type: UniformType.Vec3 },
    time: { name: u.time, type: UniformType.Float },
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
    rectPos: {
      dim: 2,
      type: AttribType.Float,
      normalize: false,
      name: a.rectPos,
    },
  },
  vertexShader: glsl`
    in vec4 ${a.position};
    in vec4 ${a.color};
    in vec2 ${a.rectPos};

    uniform mat4 ${u.matrix};
    uniform vec3 ${u.viewportCenter};
    uniform float ${u.time};

    out vec4 ${v.color};
    out vec2 ${v.rectPos};

    void main() {
      gl_Position = ${u.matrix} * ${a.position};

      ${v.color} = ${a.color};
      ${v.rectPos} = ${a.rectPos};
    }
  `,
  fragmentShader: glsl`
    precision highp float;
    out vec4 outColor;

    ${ShaderMixins.perlin3}

    in vec4 ${v.color};
    in vec2 ${v.rectPos};
    
    uniform vec3 ${u.viewportCenter};
    uniform float ${u.time};

    // Pixel-space layers at different depths retain sharp cores at every zoom.
    float stars(vec2 pixels, float size, float rarity) {
      vec2 cell = floor(pixels / size);
      vec3 seed = fract(cell.xyx * vec3(.1031, .1030, .0973));
      seed += dot(seed, seed.yxz + 33.33);
      seed = fract((seed.xxy + seed.yzz) * seed.zyx);
      vec2 d = abs(mod(pixels, size) - size * (.16 + .68 * seed.xy));
      float mag = smoothstep(rarity, 1., seed.z);
      float core = exp2(-dot(d,d) * (2.8 - 2.1 * mag));
      float sparkle = .68 + .32 * sin(${u.time} * 1.5 + seed.x * 111.);
      float flare = smoothstep(18.,45.,size) * exp2(-min(d.x, d.y)*3. - (d.x+d.y)*.45);
      return mag * (core + mag * sparkle * (flare + .28*exp2(-length(d)*.39)));
    }

    void main() {
      vec2 camera = ${u.viewportCenter}.xy;
      vec2 px = gl_FragCoord.xy;
      vec2 uv = px * .0022 + camera * .000035;
      float t = ${u.time} * .009;
      float fold = cnoise(vec3(uv, t));
      float mist = cnoise(vec3(uv * 2.4 + fold * .76, t * .72));
      float wisp = cnoise(vec3(uv * 5.8 + mist * .66, t * .45));
      float ridge = exp2(-abs(fold + .34 * mist + .1 * wisp) * 7.);
      float cloud = smoothstep(-.64, .8, mist + .25 * wisp);
      vec3 tint = mix(vec3(.40,.11,.75), vec3(.025,.55,.65), smoothstep(-.55,.58,fold));
      vec3 sky = vec3(.012,.019,.067) + tint * (.06 + cloud * (.21 + .82 * ridge));
      float farStars = stars(px + camera * .022, 13., .54);
      float nearStars = stars(px + camera * .065, 65., .72);
      sky += vec3(.41,.51,.76) * farStars + vec3(.94,.92,1.) * nearStars;
      sky *= 1. - .52 * dot(${v.rectPos} - .5, ${v.rectPos} - .5);
      outColor = vec4(sky + ${v.color}.rgb * .1, .91);
    }
  `,
};
