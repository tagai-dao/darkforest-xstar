#version 300 es
precision highp float;

in vec2 point;
uniform float time;
uniform float kind;
uniform sampler2D surface;
out vec4 pixel;

float hash(vec2 p) {
  vec3 v = fract(p.xyx * vec3(.1031, .1030, .0973));
  v += dot(v, v.yzx + 33.33);
  return fract((v.x + v.y) * v.z);
}

// A tilted equatorial plane shared by the surface and its rings.
const mat2 tilt = mat2(.9455, .3256, -.3256, .9455);
const vec3 sun = vec3(-.755, -.62, .215);

vec3 terrain(vec3 n, vec2 uv, float day) {
  vec3 rock = texture(surface, uv).rgb;
  float height = dot(rock, vec3(.36, .5, .14));
  vec3 albedo = rock;
  vec3 emission = vec3(0.);
  if (kind == 0.) {
    // Concentrate night lights in lowlands and along the coast.
    float towns = smoothstep(.4,.67,height) * (1. - smoothstep(.72,.94,height));
    float lights = hash(floor(uv * vec2(980.,490.)));
    emission = vec3(1.,.66,.22) * towns * smoothstep(.72,.95,lights) * 1.8;
    float glint = max(dot(n, normalize(sun + vec3(0,0,1))),0.);
    albedo += vec3(.38,.55,.85) * pow(glint, 46.) * (1.-height);
  } else if (kind == 1.) {
    // Incandescent fissures and dark basalt.
    float lava = smoothstep(.28,.75,height);
    albedo = mix(vec3(.23,.07,.075),vec3(1.,.48,.09),lava);
    emission = vec3(1.,.29,.035) * pow(lava,3.) * 1.7;
  } else if (kind == 2.) {
    float band = sin(uv.y * 50. + height * 1.8);
    albedo = mix(vec3(.14,.05,.4),vec3(.92,.66,1.),.43 + band*.18 + height*.38);
  } else {
    albedo = mix(vec3(.04,.24,.34),vec3(.44,1.,.87),height);
  }
  vec3 dark = vec3(.012,.018,.075) + .115 * albedo;
  return mix(dark + emission, albedo * 1.13 + .12 * emission, day);
}

// Render the bands as individual particle lanes, with the planet occluding the back half.
vec4 rings(vec2 p) {
  vec2 plane = vec2(p.x, p.y / .235);
  float r = length(plane);
  float aa = max(fwidth(r),.001);
  if (r < 1.28 || r > 2.13 || (p.y < 0. && length(p) < 1.)) return vec4(0.);
  float angle = atan(plane.y,plane.x) - time * .065;
  float grains = hash(floor(vec2(r * 270., angle * 310.)));
  float lanes = .53 + .15*sin(r*107.) + .13*sin(r*209.) + .19*grains;
  float disk = smoothstep(1.3,1.65,r) * (1.-smoothstep(1.75,2.,r));
  float gap = smoothstep(.012,.024, abs(r-1.78));
  float rail = 1. - smoothstep(.001,.003+aa, min(abs(r-1.45),abs(r-2.05)));
  float core = 1. - smoothstep(.003,.012+aa,abs(r-1.86));
  float opacity = max(disk * lanes * gap, max(.6*rail,core));
  vec3 tint = mix(vec3(.4,.34,1.),vec3(.28,.98,1.),.5+.5*cos(angle*3.));
  vec3 color = tint + .35*grains + core*.5;
  return vec4(color * opacity,opacity);
}

void main() {
  float r = length(point);
  float aa = max(fwidth(r), .001);
  vec2 p = tilt * point;
  vec4 band = kind == 0. ? rings(p) : vec4(0.);
  vec3 air = kind == 0. ? vec3(.07,.63,1.) :
    kind == 1. ? vec3(1.,.27,.033) :
    kind == 2. ? vec3(.67,.31,1.) : vec3(.12,1.,.8);
  float facing = .5 + .5 * dot(point / max(.001,r), sun.xy);
  float halo = (.27*exp(-max(0.,r-1.) * 7.) + .83*exp(-abs(r-1.)*46.)) *
    (.32 + .68*facing) * (1.-smoothstep(1.21,1.38,r));
  vec3 color = air * halo;
  float alpha = min(1.,halo);
  if (r < 1. + aa) {
    vec3 n = vec3(point,sqrt(max(0.,1.-r*r)));
    float day = smoothstep(-.19, .83, dot(n,sun));
    vec2 uv = vec2(atan(p.x, n.z) / 6.2831853 + .43 + kind*.22 + time*.004,
                   asin(clamp(p.y,-1.,1.)) / 3.1415926 + .5);
    vec3 lit = terrain(n,uv,day);
    float fresnel = pow(1. - n.z, 2.7);
    lit += air * (.06 + 1.22*fresnel + .16*day*r*r);
    lit += vec3(.45,.73,.95) * pow(facing, 4.) * smoothstep(.84,1.,r);
    lit += vec3(.68,.86,1.) * exp(-abs(r-1.) * 108.);
    float coverage = 1. - smoothstep(1.-aa,1.+aa,r);
    color = mix(color,lit,coverage);
    alpha = mix(alpha,1.,coverage);
  }
  pixel = band + vec4(color,alpha) * (1.-band.a);
}
