import { isLocatable } from "@df/gamelogic";
import { AttribType, Biome, type Planet, UniformType } from "@df/types";

import { glsl } from "../EngineUtils";
import { ShaderMixins } from "../WebGL/ShaderMixins";

const a = {
  position: "a_position",
  color: "a_color",
  color2: "a_color2",
  color3: "a_color3",
  rectPos: "a_rectPos",
  props2: "a_props2",
  props: "a_props",
};
const u = {
  matrix: "u_matrix",
  timeMatrix: "u_timeMatrix", // TODO generate this in the shader
  time: "u_time",
};
const v = {
  position: "v_position",
  color: "v_color",
  color2: "v_color2",
  color3: "v_color3",
  rectPos: "v_rectPos",
  seed: "v_seed",
  eps: "v_eps", // epsilon; clipspace of one pixel
  alpha: "v_alpha",
  distort: "v_distort",
  // props
  morphSpeed: "v_morphSpeed",
  numClouds: "v_numClouds",
  octaves: "v_octaves",
  showBeach: "v_showBeach",
};

export const PLANET_PROGRAM_DEFINITION = {
  uniforms: {
    matrix: { name: u.matrix, type: UniformType.Mat4 },
    timeMatrix: { name: u.timeMatrix, type: UniformType.Mat4 },
    time: { name: u.time, type: UniformType.Float },
  },
  attribs: {
    position: {
      dim: 3,
      name: a.position,
      type: AttribType.Float,
      normalize: false,
    },
    rectPos: {
      dim: 2,
      name: a.rectPos,
      type: AttribType.Float,
      normalize: false,
    },
    color: {
      dim: 3,
      name: a.color,
      type: AttribType.UByte,
      normalize: true,
    },
    color2: {
      dim: 3,
      name: a.color2,
      type: AttribType.UByte,
      normalize: true,
    },
    color3: {
      dim: 3,
      name: a.color3,
      type: AttribType.UByte,
      normalize: true,
    },
    // props = [octaves (int), numClouds (int), morphSpeed, showBeach (bool)]
    props: {
      dim: 4,
      name: a.props,
      type: AttribType.Float,
      normalize: false,
    },
    // [seed, eps, alpha, distort]
    props2: {
      dim: 4,
      name: a.props2,
      type: AttribType.Float,
      normalize: false,
    },
  },

  vertexShader: glsl`
    in vec4 ${a.position};
    in vec4 ${a.color};
    in vec4 ${a.color2};
    in vec4 ${a.color3};
    in vec2 ${a.rectPos};
    in vec4 ${a.props2};
    in vec4 ${a.props};

    uniform mat4 ${u.matrix};

    out vec4 ${v.position};
    out vec4 ${v.color};
    out vec4 ${v.color2};
    out vec4 ${v.color3};
    out vec2 ${v.rectPos};
    out float ${v.seed};
    out float ${v.eps};
    out float ${v.alpha};
    out float ${v.distort};

    out float ${v.octaves};
    out float ${v.numClouds};
    out float ${v.morphSpeed};
    out float ${v.showBeach};

    void main() {
      vec4 realPos = ${u.matrix} * ${a.position};
      gl_Position = realPos;

      // pass down attrs into varyings
      ${v.position} = ${a.position};
      ${v.color} = ${a.color};
      ${v.color2} = ${a.color2};
      ${v.color3} = ${a.color3};
      ${v.rectPos} = ${a.rectPos};

      // unwrap props2
      ${v.seed} = ${a.props2}.x;
      ${v.eps} = ${a.props2}.y;
      ${v.alpha} = ${a.props2}.z;
      ${v.distort} = ${a.props2}.w;

      // unwrap props
      ${v.octaves} = ${a.props}.x;
      ${v.numClouds} = ${a.props}.y;
      ${v.morphSpeed} = ${a.props}.z;
      ${v.showBeach} = ${a.props}.w;
    }
  `,

  fragmentShader: glsl`
    precision highp float;
    in vec4 ${v.position};
    in vec4 ${v.color};
    in vec4 ${v.color2};
    in vec4 ${v.color3};
    in vec2 ${v.rectPos};
    in float ${v.seed};
    in float ${v.eps};
    in float ${v.alpha};
    in float ${v.distort};

    in float ${v.octaves};
    in float ${v.numClouds};
    in float ${v.morphSpeed};
    in float ${v.showBeach};

    uniform mat4 ${u.timeMatrix};
    uniform float ${u.time};

    out vec4 outColor;

    ${ShaderMixins.simplex4}
    // Terrain rotates on the sphere. Lighting and limb scattering stay in camera space.
    vec3 surface(vec3 p, float seed, float detail) {
      vec4 q = vec4(p * 1.73, seed + ${u.time} * ${v.morphSpeed});
      float n = snoise(q);
      float layers = min(${v.octaves} + 2., 2. + floor(detail * 4.));
      float weight = .51;
      for (float i = 1.; i < layers; i++) {
        q.xyz = q.yzx * 2.12 + vec3(2.,3.,7.);
        n += snoise(q) * weight;
        weight *= .52;
      }
      float beach = 1. - smoothstep(.0, .04 + .045 * ${v.showBeach}, abs(n));
      vec3 sea = ${v.color2}.rgb * (.65 + .5 * smoothstep(-.6,.0,n));
      vec3 land = mix(${v.color}.rgb, ${v.color3}.rgb, smoothstep(.12,.82,n));
      vec3 ground = mix(sea, land, smoothstep(-.05,.05,n));
      ground += beach * (.14 + .22 * detail) * ${v.color3}.rgb;
      if (${v.numClouds} > 0. && detail > .0) {
        vec4 air = vec4(p * vec3(2.6,5.,2.6), seed + ${u.time} * .17);
        float cloud = snoise(air) + .46 * snoise(air * 2.12) + .25 * snoise(air * 4.2);
        float cover = smoothstep(.35 - .04 * ${v.numClouds}, .88, cloud);
        ground = mix(ground, vec3(.85,.94,1.), cover * .75 * detail);
      }
      return ground;
    }

    void main() {
      vec2 xy = ${v.rectPos};
      float r = length(xy);
      if (r >= 1.) discard;
      float seed = mod(${v.seed}, 997.) * .036;
      float radius = .88;
      if (${v.distort} > .0) {
        radius += ${v.distort} * .75 * snoise(vec4(xy * 3., seed, ${u.time}));
      }
      float d = r - radius;
      float aa = clamp(${v.eps} * .75, .002, .1);
      float detail = 1. - smoothstep(.008,.09,${v.eps});
      vec3 normal = vec3(xy / radius, sqrt(max(0., 1. - dot(xy,xy)/(radius*radius))));
      vec3 sun = normalize(vec3(-.74,-.63,.36));
      float daylight = smoothstep(-.24,.91,dot(normal, sun));
      vec3 hue = mix(${v.color3}.rgb, vec3(.49,.84,1.),.42);
      vec3 rim = mix(hue, vec3(.94,1.,1.), daylight * .8);
      float disc = 1. - smoothstep(-aa,aa,d);
      vec3 color = hue;
      if (disc > 0.) {
        vec3 p = mat3(${u.timeMatrix}) * normal;
        vec3 albedo = surface(p, seed, detail);
        vec3 night = vec3(.025,.027,.12) + albedo * (.23 + .16 * (1.-detail));
        color = mix(night, albedo * .98 + vec3(.035,.032,.045), daylight);
        float glint = max(0., dot(normal,normalize(sun + vec3(0.,0.,1.))));
        color += vec3(.48,.74,1.) * (.21 * pow(glint,20.));
        color += rim * pow(1. - normal.z, 2.2) * (.52 + daylight * .62);
        color += hue * (.10 + daylight * .26) * smoothstep(.72,1.,r/radius);
      }
      float glow = exp2(-max(d,0.) * 32.) * (1.-smoothstep(.95,1.,r));
      color += rim * exp2(-abs(d) * 88.) * .58;
      outColor = vec4(color, mix(glow * .68, 1., disc) * ${v.alpha});
    }
  `,
};

export const octavesFromPlanet = (p: Planet): number =>
  [
    1, // Asteroid
    1, // BrownDwarf
    2, // RedDwarf
    2, // WhiteDwarf
    2, // YellowStar
    3, // BlueStar
    3, // Giant
    3, // Supergiant
    3, // level 8
    4, // level 9
  ][p.planetLevel];

export const cloudsFromPlanet = (p: Planet): number =>
  [
    0, // Asteroid
    0, // BrownDwarf
    1, // RedDwarf
    1, // WhiteDwarf
    1, // YellowStar
    2, // BlueStar
    2, // Giant
    3, // Supergiant
    3, // level 8
    4, // level 9
  ][p.planetLevel];

export const morphFromPlanet = (p: Planet): number => {
  if (
    isLocatable(p) &&
    (p.biome === Biome.LAVA || p.biome === Biome.CORRUPTED)
  ) {
    return [
      0.8, // Asteroid
      1.0, // BrownDwarf
      1, // RedDwarf
      0.8, // WhiteDwarf
      0.6, // YellowStar
      0.6, // BlueStar
      0.4, // Giant
      0.4, // Supergiant
      0.3, // level 8
      0.25, // level 9
    ][p.planetLevel];
  }
  return 0;
};

export function distortFromPlanet(p: Planet): number {
  if (isLocatable(p) && p.biome === Biome.CORRUPTED) {
    return [
      0.04, // Asteroid
      0.06, // BrownDwarf
      0.06, // RedDwarf
      0.08, // WhiteDwarf
      0.08, // YellowStar
      0.1, // BlueStar
      0.1, // Giant
      0.12, // Supergiant
      0.13, // level 8
      0.14, // level 9
    ][p.planetLevel];
  }
  return 0;
}

export const beachFromPlanet = (p: Planet): number =>
  [
    0, // Asteroid
    0, // BrownDwarf
    0, // RedDwarf
    0, // WhiteDwarf
    1, // YellowStar
    1, // BlueStar
    1, // Giant
    1, // Supergiant
    2, // level 8
    2, // level 9
  ][p.planetLevel];

export const propsFromPlanet = (
  p: Planet,
): [number, number, number, number] => [
  octavesFromPlanet(p),
  cloudsFromPlanet(p),
  morphFromPlanet(p),
  beachFromPlanet(p),
];
