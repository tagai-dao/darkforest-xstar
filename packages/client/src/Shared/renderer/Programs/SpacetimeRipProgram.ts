import { AttribType, UniformType } from "@df/types";

import { glsl } from "../EngineUtils";
import { ShaderMixins } from "../WebGL/ShaderMixins";
import { stellarSkin } from "./StellarSkin";

const a = {
  rank: "a_rank",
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
    in vec2 ${a.rank};
    flat out float biome;
    out float rank;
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
      rank = ${a.rank}.x;
      biome = ${a.rank}.y;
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

    in float rank;
    flat in float biome;
    in vec4 ${v.color};
    in vec2 ${v.rectPos};

    in vec4 ${v.inColor1};
    in vec4 ${v.inColor2};
    in vec4 ${v.inColor3};  

    uniform float ${u.time};

    out vec4 outColor;
    ${stellarSkin}

    ${ShaderMixins.perlin3}
    void main() {
      vec2 p = mat2(.954,-.3,.3,.954) * ${v.rectPos};
      float d = length(p);
      if(d>1.) discard;
      float aa = min(.06, .6*length(dFdx(p)));
      float hole = .303 + .061*rank;
      // Bend the far side over the event horizon, keeping the nearer
      // stream in front. The approaching limb is hotter and brighter.
      float bend = exp2(-p.x*p.x*6.);
      vec2 q = vec2(p.x, (p.y - bend * (.083+.163*smoothstep(-.23,.18,p.y)))/.305);
      float r = length(q);
      float a = atan(q.y,q.x+.00001);
      float flow = a + (4.5+4.*rank)*r - ${u.time}*2.4;
      vec2 spiral = vec2(cos(flow),sin(flow))*r;
      float dust = cnoise(vec3(spiral*6.,${u.time}*.44));
      float striation = .55+.21*sin(103.*r+1.8*dust)+.19*sin(47.*r+flow*2.);
      vec3 gas = mix(${v.inColor1}.rgb,${v.inColor2}.rgb,striation);
      gas = mix(gas,${v.inColor3}.rgb,.27+.23*dust);
      Skin skin = skinAt(biome,spiral);
      float detail = 1.-smoothstep(.015,.044,aa);
      gas = mix(gas,mix(skin.base,skin.edge,clamp(.48*striation+.38*skin.vein*detail,0.,1.)),.94);
      vec3 hot = mix(skin.edge,vec3(1.),.22);
      vec3 dark = vec3(.005,.008,.023)+${v.color}.rgb*.055;
      float edge = .69+.30*rank;
      float disk = smoothstep(hole+.036,hole+.105,r)*(1.-smoothstep(edge-.16,edge,r));
      float echoes = 0.;
      // The upper arcs are lensed images of the infalling streams.
      float polar = atan(p.y,p.x+.00001);
      for(int i=0;i<3;i++){
        float k=float(i);
        float strength=smoothstep(.16+.30*k,.39+.30*k,rank);
        float curl=polar*(3.+k)-${u.time}*(2.+k);
        float dist=d-hole-.083-.067*k-.026*sin(curl);
        echoes+=strength*(.35+.65*detail)*(.58+.42*cos(curl+polar))*exp2(-abs(dist)*93.);
      }
      float back = smoothstep(-.17,.05,p.y);
      float horizon = 1.-smoothstep(hole-aa,hole+aa,d);
      disk *= 1.-back*horizon;
      float lens = exp2(-abs(d-hole-.017)*85.) * (.52+.45*back);
      vec3 c = mix(gas,hot,.69*(1.-smoothstep(.43,.65,r))) *
        (.57 + striation*.62 + dust*.48) * (1.-p.x*.6);
      float alpha = max(horizon,max(disk,max(lens,echoes)));
      c += rank * skin.edge*.84 * pow(max(0.,sin(3.*flow)),6.)*detail;
      if(alpha<.015) discard;
      c = mix(dark,c,disk/max(.001,alpha));
      c += hot * lens + mix(skin.base,hot,.6)*echoes/max(alpha,.25);
      c += skin.base*rank*lens;
      outColor=vec4(c,alpha);
    }
  `,
};
