import { AttribType, UniformType } from "@df/types";

import { glsl } from "../EngineUtils";
import { ShaderMixins } from "../WebGL/ShaderMixins";
import { stellarSkin } from "./StellarSkin";

const a = {
  position: "a_position",
  rectPos: "a_rectPos",
  color: "a_color",
  weights: "a_weights",
  props: "a_props", // leaves, reflect, mvt velocity
};
const u = {
  matrix: "u_matrix", // matrix to convert from world coords to clipspace
  time: "u_time",
};
const v = {
  color: "v_color",
  rectPos: "v_rectPos",
  weights: "v_weights",
  props: "v_props",
};

export const RUINS_PROGRAM_DEFINITION = {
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
    weights: {
      dim: 4,
      type: AttribType.Float,
      normalize: false,
      name: a.weights,
    },
    props: {
      dim: 4,
      type: AttribType.Float,
      normalize: false,
      name: a.props,
    },
  },
  vertexShader: glsl`
    in vec4 ${a.position};
    in vec4 ${a.color};
    in vec2 ${a.rectPos};
    in vec4 ${a.weights};
    in vec4 ${a.props};

    uniform mat4 ${u.matrix};

    out vec4 ${v.color};
    out vec2 ${v.rectPos};
    out vec4 ${v.weights};
    out vec4 ${v.props};

    void main() {
      gl_Position = ${u.matrix} * ${a.position};
  
      ${v.color} = ${a.color};
      ${v.rectPos} = ${a.rectPos};
      ${v.weights} = ${a.weights};
      ${v.props} = ${a.props};
    }
  `,
  fragmentShader: glsl`
    ${ShaderMixins.PI}

    precision highp float;

    in vec4 ${v.color};
    in vec2 ${v.rectPos};
    in vec4 ${v.weights};
    in vec4 ${v.props};

    uniform float ${u.time};

    out vec4 outColor;
    ${stellarSkin}

    // Axial cut through the rotating housing. All parts share one depth test.
    float profile(vec2 p, vec2 halfSize) {
      vec2 d = abs(p) - halfSize;
      return length(max(d,0.)) + min(max(d.x,d.y),0.);
    }
    float forge(vec3 p, float phase) {
      float r = length(p.xy);
      float angle = atan(p.y,p.x+.00001) + phase;
      float n = ${v.props}.x;
      float seam = (abs(fract(angle*n / (2.*PI))-.5)-.408)*(6.28/n)*.82;
      float armor = max(profile(vec2(r-.78,p.z),vec2(.136,.12)),seam)-.021;
      float ring = profile(vec2(r-.62,p.z+.038),vec2(.081,.101))-.018;
      float spindle = profile(vec2(r-.385,p.z-.01),vec2(.08,.179))-.016;
      float brace = max(profile(vec2(r-.505,p.z+.06),vec2(.14,.057)),
        (abs(fract((angle-2.*phase)*.955)-.5)-.109)*.48)-.014;
      // Raised radial gantries and a second, counter-rotating crown.
      if(n>=9.) {
        float rails = (abs(fract(angle*4./(2.*PI))-.5)-.067)*1.03;
        armor=min(armor,max(profile(vec2(r-.735,p.z-.158),vec2(.218,.06)),rails)-.012);
      }
      if(n>=12.) {
        float jaws = (abs(fract((angle-2.*phase)*8./(2.*PI))-.5)-.23)*.33;
        ring=min(ring,max(profile(vec2(r-.43,p.z-.24),vec2(.084,.059)),jaws)-.012);
      }
      float core = length(p)-(.217+.006*(n-6.));
      return min(core,min(min(armor,ring),min(brace,spindle)));
    }

    void main() {
      vec2 xy = ${v.rectPos};
      if(dot(xy,xy)>1.) discard;
      float px = length(dFdx(xy));
      vec3 axis = normalize(vec3(.27,.74,.75));
      vec3 right = normalize(cross(vec3(0.,1.,0.),axis));
      mat3 view = transpose(mat3(right, cross(axis,right), axis));
      vec3 ray = view * vec3(0.,0.,1.);
      vec3 p = view * vec3(xy,.96);
      float phase = ${u.time} * (.15 + .04*${v.props}.z) + ${v.weights}.x * 4.;
      float eps = clamp(px * .26,.002,.036);
      bool hit = false;
      for(int i=0;i<32;i++) {
        float d = forge(p,phase);
        if(d<eps){hit=true;break;}
        p -= ray*d;
        if(dot(p,ray)<-.94) break;
      }
      if(!hit) discard;
      vec2 e = vec2(max(.005,eps),0.);
      vec3 normal = normalize(vec3(
        forge(p+e.xyy,phase) - forge(p-e.xyy,phase),
        forge(p+e.yxy,phase) - forge(p-e.yxy,phase),
        forge(p+e.yyx,phase) - forge(p-e.yyx,phase)));
      vec3 sun = view * normalize(vec3(-.6,.74,.5));
      float light = max(0.,dot(normal,sun));
      float spec = pow(max(0., dot(normal,normalize(ray+sun))),32.);
      float r = length(p.xy);
      float a = atan(p.y,p.x+.0001)+phase;
      vec3 tint = .18 + ${v.color}.rgb * .85;
      float rank = (${v.props}.x-6.)/9.;
      Skin skin=skinAt(${v.props}.w,vec2(cos(a),sin(a))*r);
      float vein = skin.vein*(1.-smoothstep(.022,.07,px));
      vec3 plasma = mix(skin.base,skin.edge,.55+.33*rank);
      float slots = abs(fract(a *${v.props}.x/(2.*PI))-.5);
      float unit = floor((a/6.283+.5)*${v.props}.x);
      float trim = mod(unit,3.);
      vec3 metal = vec3(.22,.285,.38) + tint*.06;
      if (r > .68) {
        metal = vec3(.37,.445,.548) + tint*.05 + trim*.055;
        if (r > .85 && r < .877) metal *= .27;
        if (r < .746 || slots > .366) metal *= .53;
        if (slots<.31 && r>.754 && r<.835) metal *= .24;
        if (r>.795 && r<.823 && slots<.265 && trim>0.) metal += .24;
        if(r>.89 && slots<.185)metal*=.75;
      }
      metal *= .45+skin.base*1.13;
      if(r>.72 && slots<.37)metal+=skin.edge*vein*.32;
      vec3 rgb = metal * (.21 + light*.89) + vec3(.72,.87,1.)*spec;
      rgb += vec3(.06,.13,.22)*max(0.,dot(normal,view*vec3(.6,-.66,.2)));
      if(r>.752 && r<.793 && slots<.245) rgb = plasma*(.66+.66*smoothstep(-.4,.9,cos(a*3.)));
      if( r>.89 && r<.923 && slots<.18) rgb = vec3(.12,.18,.29);
      if(abs(r-.57)<.017 || abs(r-.347)<.016) rgb = plasma*1.6;
      if(abs(r-.643)<.008)rgb=vec3(.55,.68,.9);
      if(rank>.31 && p.z>.151 && r>.51) {
        rgb = mix(vec3(.4,.48,.6), skin.base+.18,rank)*(.47+light);
        float panel=abs(fract(a*4./(2.*PI))-.5);
        if(panel<.036 && r<.90) rgb*=.21;
        if(panel<.016 && r>.65 && r<.80) rgb=plasma*1.32;
        if(abs(r-.84)<.013)rgb=skin.edge*1.3;
        if(r>.928)rgb*=.46;
      }
      if(rank>.64 && p.z>.2 && r<.54 && r>.32) {
        rgb=vec3(.65,.74,.89)*(.46+light);
        if(r<.39 || r>.49) rgb*=.25;
        if(abs(r-.376)<.012 || abs(r-.467)<.008) rgb=skin.edge;
      }
      if(rank>.84 && r>.89 && slots<.22 && p.z<.13) {
        rgb*=.36;
        if(abs(p.z-.03)<.023 || abs(p.z+.065)<.015)rgb=skin.edge;
      }
      if(length(p)<.242+.054*rank) {
        float facing = max(dot(normal,ray),0.);
        rgb = mix(skin.base, skin.edge+.17,pow(facing,3.)) + plasma*.37*light;
        rgb+=vec3(.21,.35,.31)*rank*rank;
        rgb += skin.edge*.18*sin(p.y*99.+${u.time}*2.);
      }
      outColor=vec4(rgb,1.);
    }
  `,
};
