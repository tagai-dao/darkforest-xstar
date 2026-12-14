import { AttribType, UniformType } from "@df/types";

import { glsl } from "../EngineUtils";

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
    sky: { name: "u_sky", type: UniformType.Texture },
    skyWindow: { name: "u_skyWindow", type: UniformType.Vec3 },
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
    out vec2 v_sky;
    uniform vec3 u_skyWindow;

    void main() {
      gl_Position = ${u.matrix} * ${a.position};

      // The distant galaxy moves slowly and never stretches with the map zoom.
      vec2 centered = gl_Position.xy * vec2(.5,-.5);
      float aspect = u_skyWindow.x;
      vec2 crop = min(vec2(1.),vec2(aspect,1./aspect));
      v_sky = .5 + centered * crop * .94 + u_skyWindow.yz;
      ${v.color} = ${a.color};
      ${v.rectPos} = ${a.rectPos};
    }
  `,
  fragmentShader: glsl`
    precision highp float;
    out vec4 outColor;



    in vec4 ${v.color};
    in vec2 ${v.rectPos};
    in vec2 v_sky;
    uniform sampler2D u_sky;
    
    uniform float ${u.worldPerPixel};
    uniform float ${u.time};

    // Keep every star fixed to a world cell. As the camera zooms, fade
    // octaves at both ends instead of scattering new points across the sky.
    vec3 starLayer(vec2 world, float cellSize) {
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
      float radius = .36 + .20 * mag + .24 * size + .29 * rare;
      float core = exp2(-1.45 * r2 / (radius * radius));
      float halo = rare * rare * exp2(-.18 * r2) * .095;
      float temp = fract(dot(seed,vec3(37.,61.,73.)));
      vec3 color = mix(vec3(.40,.68,1.),vec3(.90,.95,1.),smoothstep(.08,.82,temp));
      color = mix(color,vec3(1.,.73,.45),smoothstep(.82,.98,temp));
      float pulse = 1. + .12 * size * sin(${u.time} * (.6 + seed.y) + 24. * seed.x);
      float brightness = (.16 + size * .42) * mag + .76 * rare;
      return weight * pulse * brightness * (core * mix(color, vec3(1.), .34 * rare) + halo * color);
    }

    void main() {
      vec2 world = ${v.rectPos};
      vec3 sky = texture(u_sky,v_sky).rgb;
      sky = sky * vec3(.72,.76,.83) + vec3(.004,.007,.019);
      float cellSize = exp2(floor(log2(${u.worldPerPixel} * 8.)));
      sky += starLayer(world, cellSize);
      sky += starLayer(world, cellSize * 2.);
      sky += starLayer(world, cellSize * 4.);
      sky += starLayer(world, cellSize * 8.);
      outColor = vec4(sky + ${v.color}.rgb * .1, 1.);
    }
  `,
};
