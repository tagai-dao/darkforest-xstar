import { AttribType, UniformType } from "@df/types";

import { glsl } from "../EngineUtils";

// Local coordinates are measured along and across the chord in screen pixels.
// All five threads and the travelling light fit in one strip per link.
export const WORMHOLE_PROGRAM = {
  uniforms: {
    matrix: { name: "u_matrix", type: UniformType.Mat4 },
    time: { name: "u_time", type: UniformType.Float },
  },
  attribs: {
    vertex: {
      dim: 4,
      type: AttribType.Float,
      normalize: false,
      name: "a_vertex",
    },
    anchors: {
      dim: 4,
      type: AttribType.Float,
      normalize: false,
      name: "a_anchors",
    },
    link: { dim: 4, type: AttribType.Float, normalize: false, name: "a_link" },
  },
  vertexShader: glsl`
   in vec4 a_vertex;
   in vec4 a_link;
   in vec4 a_anchors;
   out vec4 v_labels;
   uniform mat4 u_matrix;
   out vec2 v_local;
   flat out vec4 v_link;
   void main(){
     gl_Position = u_matrix * vec4(a_vertex.xy, 0., 1.);
     v_local = a_vertex.zw;
     v_link = a_link;
     // Signed distance in pixels to the two planet label columns.
     v_labels = vec4(a_vertex.x - a_anchors.x, a_vertex.z - a_anchors.z,
                     a_vertex.x - a_anchors.y, a_link.x - a_vertex.z - a_anchors.w);
   }
 `,
  fragmentShader: glsl`
   precision highp float;
   in vec2 v_local;
   in vec4 v_labels;
   float nearLabel(vec2 offset) {
     return (1. - smoothstep(16., 33., abs(offset.x))) *
            (1. - smoothstep(38., 72., offset.y));
   }
   flat in vec4 v_link;
   uniform float u_time;
   out vec4 outColor;

   // Each moving crest has a short leading edge and a longer tail.
   float trail(float p, float period) {
     float dx = (fract(p + .5) - .5) * period;
     return exp2(-abs(dx) * (dx > 0. ? .19 : .034));
   }
   void main() {
     float span = v_link.x;
     float phase = v_link.y;
     float focus = v_link.z;
     // Negative values indicate pending links. Confirmed links carry the
     // fraction of the original curve already established, from source to exit.
     bool pending = v_link.w < 0.;
     float progress = pending ? 1. : v_link.w;
     float behind = span * progress - v_local.x;
     if (behind < 0.) discard;
     float t = clamp(v_local.x / span, 0., 1.);
     float arch = 4. * t * (1. - t);
     float width = min(15., span * .032);
     float bend = min(64., span * .096);
     float y = v_local.y + bend * arch;
     if (abs(y) > width + 12.) discard;
     float edge = min(v_local.x, span - v_local.x);
     float fade = smoothstep(0., min(18., span * .15), edge);
     fade *= 1. - .72 * smoothstep(46., 120., span) *
             max(nearLabel(v_labels.xy), nearLabel(v_labels.zw));
     float detail = smoothstep(42., 190., span);
     float beat = 6.2831853 * (phase + .96 * t) - .91 * u_time;
     float head = (1. - smoothstep(0., 54., behind)) *
                  (1. - smoothstep(.92, 1., progress));
     float spread = width * arch * (1. - .94 * head);
     float period = clamp(span,160.,368.);
     float crest = trail(v_local.x / period - .235 * u_time + phase,period);
     float echo = trail(-v_local.x / period - .162 * u_time + phase + .36,period);
     float light = 0.;
     vec3 tint = vec3(0.);
     for(int i = -2; i <= 2; i++){
       float k = float(i);
       float weight = 1. - .22 * abs(k);
       float wave = .74 * sin(beat + 1.29*k) + .20 * sin(1.62*beat - 1.8*k);
       float d = y - spread * wave;
       float flow = i == 0 ? crest : (i == -2 ? echo : 0.);
       float thickness = .79 + .16 * focus + .57 * flow + head;
       float core = exp2(-1.8 * d*d / (thickness*thickness));
       float mist = exp2(-.085 * d*d);
       float strength = (core * (.62 + .14 * focus) + mist * .095) * weight;
       strength += flow * (.53 * core + .32 * mist);
       if (i != 0) strength *= detail;
       vec3 hue = mix(vec3(.51,.48,1.), vec3(.94,.60,1.), .5 + .24 * k);
       if (i == 0) hue = vec3(.78,.76,1.);
       if (i == -2) hue = vec3(.39,.83,1.);
       tint += strength * mix(hue,vec3(.91,.98,1.),flow);
       light += strength;
     }
     if(pending) {
       float dash = fract((v_local.x - 20.*u_time)/18.);
       fade *= .55 * smoothstep(0.,.09,dash) * (1.-smoothstep(.53,.66,dash));
     }
     float alpha = (1. - exp2(-2.15*light)) * fade;
     alpha *= mix(.54,1.,smoothstep(9.,100.,span));
     outColor = vec4(mix(tint/max(light,.0001), vec3(.8,.96,1.), head*.86), alpha);
   }
 `,
};
