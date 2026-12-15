import type { MaterialType } from "@df/types";
import * as T from "three";

import { getMaterialColor } from "../../Utils/materialColor";
import {
  box,
  glow,
  group,
  light,
  mesh,
  metal,
  random,
  ring,
  smooth,
  sparks,
  tau,
} from "./space";

// A sheared orbital disk with an opaque event horizon occluding its far side.
function blackHole(parent: T.Object3D) {
  const hole = group(parent);
  mesh(hole, new T.SphereGeometry(0.96, 72, 44), light(0x03010b));
  const photon = group(hole);
  ring(photon, 0.97, 0.015, light(0xffd7fc));
  for (let i = 0; i < 11; i++)
    ring(
      photon,
      0.99 + i * 0.011,
      0.009,
      new T.MeshBasicMaterial({
        color: 0xbc60fe,
        transparent: true,
        opacity: 0.64 / (i + 1),
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
  glow(hole, 0xd445ff, 6, 1.35);
  const gas = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    uniforms: { time: { value: 0 } },
    vertexShader: `varying vec2 p;
 void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 p;uniform float time;
 void main(){
 float r=length(p);
 float a=atan(p.y,p.x)-time*1.45;
 float eddy=.022*sin(a*4.+r*9.)+.014*sin(a*7.-r*23.+time);
 float u=r+eddy;float b=sin(78.*u+a*3.)*.21+sin(147.*u+a*7.)*.12+sin(19.*u)*.14+.71;
 float intensity=exp(-max(0.,u-1.)*1.72)*smoothstep(.88,1.04,u)*(1.-smoothstep(2.7,3.9,r));
 vec3 gas=mix(vec3(.41,.14,1.),vec3(1.,.38,.82),.55+.45*sin(a+u*4.));
 gl_FragColor=vec4(gas*1.64+vec3(.7,.55,.12)*intensity,intensity*b);
 }`,
  });
  const plane = mesh(hole, new T.RingGeometry(0.88, 4, 128), gas);
  plane.rotation.x = 1.29;
  hole.rotation.z = 0.34;
  return { hole, gas, photon };
}

export function rift(
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  material: number,
) {
  const { hole, gas, photon } = blackHole(scene);
  const color = new T.Color(
    material === 0
      ? "#cdeaff"
      : getMaterialColor(material as MaterialType).slice(0, 7),
  );
  const gem = metal(color.getHex());
  gem.emissive.copy(color).multiplyScalar(0.48);
  const frame = metal(0x9aaabc),
    seam = light(0x9feaff),
    tile = metal(0xe2ab52);
  const glass = new T.MeshPhongMaterial({
    color: color.clone().lerp(new T.Color(0xbbeaff), 0.55),
    shininess: 120,
    specular: 0xffffff,
    opacity: 0.2,
    transparent: true,
    depthWrite: false,
  });
  const cargo = Array.from({ length: 3 }, (_, index) => {
    const root = group(scene);
    const casing = group(root);
    const crystals = Array.from({ length: 38 }, (_entry, i) => {
      const c = mesh(
        root,
        new T.OctahedronGeometry(0.115 + random(i) * 0.085),
        gem,
      );
      c.scale.y = 1.42;
      c.rotation.set(i * 2.4, i * 1.55, i * 0.65);
      return c;
    });
    box(casing, glass, 1.21, 1.21, 1.21);
    for (const x of [-0.6, 0.6])
      for (const y of [-0.6, 0.6]) {
        box(casing, frame, 1.23, 0.054, 0.054, 0, x, y);
        box(casing, frame, 0.054, 1.23, 0.054, x, 0, y);
        box(casing, seam, 0.026, 0.026, 1.23, x, y, 0);
        for (const z of [-0.6, 0.6]) {
          box(casing, frame, 0.17, 0.17, 0.17, x, y, z);
          box(casing, tile, 0.093, 0.045, 0.18, x, y, z);
        }
      }
    return (t: number) => {
      const pack = smooth((t - 0.63) / 0.93);
      const fall = smooth((t - 1.62 - index * 0.31) / 1.19);
      const size =
        (1 - smooth((fall - 0.76) / 0.24)) *
        (index === 0 ? 1 : smooth((t - 1.53 - index * 0.12) * 4));
      root.visible = size > 0.005;
      if (!root.visible) return;
      const angle = fall * 3.9;
      root.scale.setScalar((1.37 - 0.95 * fall) * size);
      root.position.set(
        1.65 - (1 - fall) * ((2.79 + index * 1.52) * Math.cos(angle) + 0.35),
        -0.18 +
          Math.sin(angle * 1.38) * (1 - fall) * 1.75 -
          index * 0.32 * (1 - fall),
        1.3 - 4.8 * fall,
      );
      root.rotation.set(
        0.28 + t * 0.17,
        0.83 + t * 0.69,
        0.09 + t * 0.19 + angle,
      );
      casing.scale.setScalar(pack);
      crystals.forEach((item, i) => {
        const u = (1 - pack) * (0.6 + random(i + 24) * 2.8);
        item.position.set(
          ((i % 3) - 1) * 0.32 + Math.sin(i) * u,
          ((Math.floor(i / 3) % 4) - 1.5) * 0.25 + Math.cos(i) * u,
          (Math.floor(i / 12) - 1) * 0.29 + Math.sin(3 * i) * u,
        );
      });
    };
  });
  const gold = sparks(scene, 950, 0xffca51, 0.115);
  const plume = glow(scene, 0xffaa27, 3.2, 0.8);
  return (t: number) => {
    const zoom = smooth(t / 1.35),
      finish = smooth((t - 3.2) / 0.85);
    camera.position.set(0, 0.31, 9.1 - zoom * 2 + finish * 1.3);
    camera.lookAt(0, 0, 0);
    hole.position.set(1.75 * zoom, 0.55 * zoom, -2.4);
    hole.scale.setScalar(1.95 - 0.68 * zoom - 0.82 * finish);
    photon.lookAt(camera.position);
    gas.uniforms.time.value = t;
    cargo.forEach((step) => step(t));
    plume.position.set(1.65, 0.22, -0.8);
    plume.material.opacity = Math.sin(smooth((t - 2.19) / 1.65) * Math.PI);
    gold((i, pos) => {
      const u = smooth((t - 2.37 - random(i) * 0.98) / 1.19);
      const a = i * tau * 0.618,
        r = Math.sin(u * Math.PI) * random(i + 101) * 0.55;
      pos.setXYZ(
        i,
        1.65 * (1 - u) +
          r * Math.cos(a) +
          3.7 * smooth((t - 3.78 - random(i + 18) * 0.39) / 0.65),
        0.24 * (1 - u) +
          Math.sin(u * Math.PI) * 1.1 +
          r * Math.sin(a) +
          2.7 * smooth((t - 3.78 - random(i + 18) * 0.39) / 0.65),
        u === 0 || u === 1 ? 20 : 1.5 * u,
      );
    });
  };
}
