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
  worldPerPixel: "u_worldPerPixel",
  time: "u_time",
};
const v = {
  color: "v_color",
  rectPos: "v_rectPos",
};

export const UNMINED_PROGRAM_DEFINITION = {
  uniforms: {
    matrix: { name: u.matrix, type: UniformType.Mat4 },
    worldPerPixel: { name: u.worldPerPixel, type: UniformType.Float },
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
    
    uniform float ${u.worldPerPixel};
    uniform float ${u.time};

    // Keep every star fixed to a world cell. As the camera zooms, fade
    // octaves at both ends instead of scattering new points across the sky.
    vec3 starLayer(vec2 world, float cellSize, float cluster) {
      float pixels = cellSize / ${u.worldPerPixel};
      vec2 q = world / cellSize;
      vec2 cell = floor(q) + log2(cellSize) * vec2(23., 71.);
      vec3 seed = fract(cell.xyx * vec3(.1031, .1030, .0973));
      seed += dot(seed, seed.yxz + 33.33);
      seed = fract((seed.xxy + seed.yzz) * seed.zyx);
      vec2 d = (fract(q) - (.145 + .71 * seed.xy)) * pixels;
      float r2 = dot(d,d);
      float weight = smoothstep(4., 8., pixels) * (1. - smoothstep(32.,64.,pixels));
      float size = smoothstep(6., 37., pixels);
      float rare = smoothstep(.90, 1., seed.z) * size;
      float mag = seed.z * seed.z;
      float radius = .46 + .30 * mag + .46 * size + .63 * rare;
      float core = exp2(-1.45 * r2 / (radius * radius));
      float halo = rare * rare * exp2(-.067 * r2) * .26;
      float temp = fract(dot(seed,vec3(37.,61.,73.)));
      vec3 color = mix(vec3(.40,.68,1.),vec3(.90,.95,1.),smoothstep(.08,.82,temp));
      color = mix(color,vec3(1.,.73,.45),smoothstep(.82,.98,temp));
      float pulse = 1. + .12 * size * sin(${u.time} * (.6 + seed.y) + 24. * seed.x);
      float brightness = (.21 + size * .53 + cluster * .83) * mag + 1.33 * rare;
      return weight * pulse * brightness * (core * mix(color, vec3(1.), .34 * rare) + halo * color);
    }

    void main() {
      vec2 world = ${v.rectPos};
      vec2 uv = world / 4800.;
      float t = ${u.time} * .003;
      float fold = cnoise(vec3(uv, t));
      float mist = cnoise(vec3(uv * 2.4 + fold * .76, t * .72));
      float wisp = cnoise(vec3(uv * 5.8 + mist * .66, t * .45));
      float dust = cnoise(vec3(uv * 14.3 + wisp * .56, t * .35));
      float grain = cnoise(vec3(uv * 38.4 + dust * .5, t * .24));
      // A broken stream of stars, with cooler clouds and warm dust at its core.
      float lane = sin(2.15 * (uv.y - uv.x * .42) + .32 + fold * .58 + mist * .27);
      float dist = lane + wisp * .13 + dust * .072 + grain * .036;
      float band = exp2(-dist * dist * 13.);
      float light = smoothstep(-.56, .78, .64 * mist + .56 * wisp + dust * .38 + grain * .24);
      float fissure = exp2(-abs(dist + .07 * mist) * 23.);
      float cluster = band * (.45 + .88 * light) * (1. - .79 * fissure);
      vec3 tint = mix(vec3(.28,.08,.55), vec3(.01,.31,.49), smoothstep(-.62,.56,fold));
      vec3 sky = vec3(.008,.014,.044) + tint * (.08 + .25 * light);
      vec3 gas = mix(vec3(.125,.36,.72), vec3(.62,.36,.55), smoothstep(-.45,.46,mist+.36*dust));
      sky += gas * cluster * (.11 + .46 * light);
      float cellSize = exp2(floor(log2(${u.worldPerPixel} * 8.)));
      sky += starLayer(world, cellSize, cluster);
      sky += starLayer(world, cellSize * 2., cluster);
      sky += starLayer(world, cellSize * 4., cluster);
      sky += starLayer(world, cellSize * 8., cluster);
      outColor = vec4(sky + ${v.color}.rgb * .1, 1.);
    }
  `,
};
