import * as T from "three";

import type { ArtifactIndex } from "./director";
import {
  glow,
  group,
  light,
  mesh,
  metal,
  random,
  ring,
  smooth,
  tau,
} from "./space";

export const hues = { 1: 0xff278b, 4: 0x26ffb1, 5: 0xaf57ff, 6: 0xff9c1f };

// Swirling material embedded in the relic. Surface coordinates turn with the mesh.
function heart(parent: T.Object3D, r: number, color: number, isPortal = false) {
  const mat = new T.ShaderMaterial({
    uniforms: {
      t: { value: 0 },
      hue: { value: new T.Color(color) },
      hole: { value: isPortal ? 1 : 0 },
    },
    vertexShader: `varying vec3 n;
 void main(){n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 n; uniform float t,hole; uniform vec3 hue;
 void main(){
 vec3 v=normalize(n);
 float r=length(v.xy),a=atan(v.y,v.x+.00001)+4.*r-.64*t;
 float u=sin(7.*a+4.*sin(11.*r-2.*t))+cos(13.*a+8.*r+t);
 float f=.54+.23*u+.18*sin(80.*r+3.*u+t);
 float rim=pow(1.-abs(v.z),2.);
 float p=mix(.52+f, smoothstep(.12,.9,r)*(.11+f*.75),hole);
 gl_FragColor=vec4(hue*p+vec3(1.,.82,.67)*(rim*1.45+pow(max(0.,f),7.)*.15*p),1.);
 #include <colorspace_fragment>
 }`,
  });
  mesh(parent, new T.SphereGeometry(r, 52, 36), mat);
  glow(parent, color, r * 5, 0.85);
  return (time: number) => {
    mat.uniforms.t.value = time;
  };
}

function portal(parent: T.Object3D) {
  const core = heart(parent, 0.59, hues[5], true);
  const white = metal(0xd9dcee),
    gold = metal(0xe9a057),
    edge = light(0xe8bcff);
  const axes = [group(parent), group(parent)];
  for (const [i, axis] of axes.entries()) {
    const radius = i ? 1.16 : 0.97;
    ring(axis, radius, 0.086, gold);
    ring(axis, radius - 0.097, 0.012, edge);
    for (let j = 0; j < 12; j++) {
      const sector = group(axis);
      sector.rotation.z = (j * tau) / 12;
      const shell = ring(sector, radius, 0.104, white, tau / 12 - 0.036);
      shell.scale.z = 1.17;
      ring(sector, radius + 0.106, 0.009, edge, 0.22);
    }
    const trace = ring(axis, radius + 0.17, 0.009, light(0xcc88ff), 4.1);
    trace.rotation.z = i * 2;
    glow(axis, 0xd266ff, 0.8, 1, radius + 0.17);
  }
  return (t: number, p: number) => {
    core(t);
    axes.forEach((a, i) => {
      const sign = i ? 1 : -1;
      a.position.x = sign * (1 - p) * 2.2;
      a.rotation.set(
        i ? 0.78 : -0.95,
        0.32 + 0.42 * Math.sin(t + i),
        sign * (t * 0.65 + 4.5 * (1 - p)),
        "ZXY",
      );
    });
  };
}

function bloom(parent: T.Object3D) {
  const root = group(parent, 0, -0.34);
  const jewel = metal(0x31ef9a);
  jewel.emissive.setHex(0x057445);
  const crystal = mesh(root, new T.OctahedronGeometry(0.54), jewel, 0, 0.69);
  crystal.scale.y = 1.7;
  const leaves: T.Group[] = [];
  const colors = [metal(0x06755a), metal(0x15c997), metal(0x7cf4b6)];
  const gold = metal(0xffca71),
    vein = light(0x9cffe8);
  for (let i = 0; i < 21; i++) {
    const tier = Math.floor(i / 7),
      length = 1.5 - 0.19 * tier;
    const joint = group(root, 0, -0.48 + 0.22 * tier);
    joint.rotation.y = (i * tau) / 7 + tier * 0.4;
    const leaf = group(joint, 0, 0, 0.12);
    leaves.push(leaf);
    const shape = new T.OctahedronGeometry(1);
    const petal = mesh(leaf, shape, colors[tier], 0, length * 0.5, 0.11);
    petal.scale.set(0.36 - 0.05 * tier, length * 0.5, 0.145);
    const edge = mesh(
      leaf,
      new T.OctahedronGeometry(1),
      gold,
      0,
      length * 0.5,
      0.083,
    );
    edge.scale.set(0.38 - 0.05 * tier, length * 0.51, 0.105);
    const tip = mesh(
      leaf,
      new T.OctahedronGeometry(0.04),
      vein,
      0,
      length,
      0.11,
    );
    tip.scale.y = 1.9;
  }
  const pulse = glow(root, 0x48ffae, 2.3, 0.83, 0, 0.69, 0.31);
  return (t: number, p: number) => {
    crystal.rotation.y = t * 1.1;
    root.rotation.y = t * 0.52;
    pulse.material.opacity = 0.68 + 0.24 * Math.sin(4 * t);
    leaves.forEach((leaf, i) => {
      const k = Math.floor(i / 7);
      leaf.rotation.x =
        (1.31 - k * 0.46) * smooth(p * 1.72 - k * 0.32) +
        0.05 * Math.cos(t * 2 + i);
    });
  };
}

function pearl(parent: T.Object3D) {
  const core = heart(parent, 0.91, hues[1]);
  const geo = new T.IcosahedronGeometry(1.12, 1);
  const verts = geo.getAttribute("position");
  const tiles: T.Mesh[] = [];
  const shell = metal(0xd51869),
    rose = metal(0xff9db8),
    ivory = metal(0xfbe2ed);
  for (let j = 0; j < verts.count; j += 3) {
    const a = [0, 1, 2].map((k) =>
      new T.Vector3().fromBufferAttribute(verts, j + k),
    );
    const c = a[0]
      .clone()
      .add(a[1])
      .add(a[2])
      .multiplyScalar(1 / 3);
    // Leave a window into the pulsing pink core.
    if (c.z > 0.81) continue;
    const tri = new T.BufferGeometry().setFromPoints(
      a.map((p) => p.sub(c).multiplyScalar(0.92).add(c)),
    );
    tri.computeVertexNormals();
    const enamel = j % 5 === 0 ? rose : shell;
    const tile = mesh(parent, tri, j % 7 === 0 ? ivory : enamel);
    tiles.push(tile);
  }
  geo.dispose();
  return (t: number, p: number) => {
    core(t);
    parent.rotation.z = t * 0.35;
    tiles.forEach((tile, i) => {
      const k = 1 - smooth(p * 1.5 - random(i) * 0.5);
      tile.rotation.set(k * 3 * random(i + 10), k * 4, k * 6);
      tile.scale.setScalar(1 + 2.5 * k + 0.018 * Math.sin(t * 4));
    });
  };
}

function sun(parent: T.Object3D) {
  const core = heart(parent, 0.575, hues[6]);
  const gold = metal(0xffac33),
    cream = metal(0xffebc3),
    amber = light(0xffcc55);
  const fins: T.Group[] = [];
  for (let i = 0; i < 6; i++) {
    const joint = group(parent);
    joint.rotation.z = (i * tau) / 6;
    const fin = group(joint);
    fins.push(fin);
    const poly = mesh(
      fin,
      new T.OctahedronGeometry(1),
      i % 2 ? gold : cream,
      0,
      0.69,
      -0.34,
    );
    poly.scale.set(0.31, 0.22, i % 2 ? 1.05 : 1.48);
    poly.rotation.x = 0.26;
    const streak = mesh(fin, new T.OctahedronGeometry(1), amber, 0, 0.8, -0.68);
    streak.scale.set(0.045, 0.035, 1.56);
    streak.rotation.x = 0.23;
  }
  ring(parent, 0.66, 0.031, gold);
  return (t: number, p: number) => {
    core(t);
    parent.rotation.set(0.37, -0.94, t * 0.42, "YXZ");
    fins.forEach((g, i) => {
      g.position.y = (1 - smooth(1.4 * p - i * 0.075)) * 2;
    });
  };
}
export function relic(parent: T.Object3D, index: ArtifactIndex) {
  const model = group(parent),
    body = group(model);
  const update = { 1: pearl, 4: bloom, 5: portal, 6: sun }[index](body);
  return (time: number, p: number) => {
    model.scale.setScalar(0.05 + 0.95 * smooth(p * 2.9));
    model.rotation.y = 0.33 * Math.sin(time * 0.97);
    model.position.y = 0.055 * Math.sin(time * 2);
    update(time, p);
  };
}
