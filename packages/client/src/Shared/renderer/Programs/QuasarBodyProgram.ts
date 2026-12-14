import { AttribType, UniformType } from "@df/types";

import { glsl } from "../EngineUtils";
import { ShaderMixins } from "../WebGL/ShaderMixins";

const a = {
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

export const QUASARBODY_PROGRAM_DEFINITION = {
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
    ${ShaderMixins.PI}

    precision highp float;

    in vec4 ${v.color};
    in vec2 ${v.rectPos};

    uniform float ${u.time};

    out vec4 outColor;

    ${ShaderMixins.perlin3}
    void main() {
      vec2 p = ${v.rectPos};

      float core = length(p);
      // Ray intersection with the oblique plasma plane. Its near rim
      // occludes the star, and the star eclipses the far rim.
      vec2 q = vec2(p.x,p.y/.35);
      float r = length(q);
      float z = sqrt(max(0., .375*.375-core*core));
      float theta = atan(q.y,q.x+.00001);
      bool sphere = core < .375;
      vec3 hue = vec3(.025,.275,.7) + ${v.color}.rgb*.19;
      vec3 c = vec3(0.);
      float alpha=0.;
      if(sphere){
        vec3 n=vec3(p,z)/.375;
        float grain = cnoise(n*5. + vec3(0.,0.,${u.time})) + .48*cnoise(n*11.-${u.time});
        c = mix(hue*.86, vec3(1.09,1.34,1.35), pow(n.z,1.7)*.89+.32*grain);
        c += .25 * max(0.,dot(n,vec3(-.7,.61,.4)));
        alpha = 1.;
      }
      if(r<1. && (!sphere || -q.y*.937>z)){
        float inner = smoothstep(.34,.43,r);
        float wave = theta*3. - r*17. + ${u.time}*6.;
        float lines = .47+.24*sin(72.*r + 1.3*sin(wave))+.22*sin(140.*r+wave);
        float power = smoothstep(1.,1.72,1.98-r);
        vec3 disk = mix(hue,vec3(.8,.97,1.),power*.43) * (.30+lines);
        disk += vec3(.24,.61,1.)*exp2(-abs(r-.925)*111.);
        float fog = inner * (1.-smoothstep(.94,1.,r));
        c=mix(c,disk,fog);
        alpha=max(alpha,fog);
      }
      if(alpha<.01) discard;
      outColor=vec4(c,alpha);
    }
  `,
};
