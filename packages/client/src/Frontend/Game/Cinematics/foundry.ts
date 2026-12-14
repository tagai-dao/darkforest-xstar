import * as T from "three";

import type { Playback } from "./director";
import { hues, relic } from "./relics";
import {
  box,
  glow,
  group,
  instanced,
  lamp,
  light,
  mesh,
  metal,
  random,
  ring,
  smooth,
  sparks,
  tau,
} from "./space";

export function foundry(
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  run: Playback,
) {
  const steel = metal(0x273750),
    silver = metal(0xb3bfd1),
    gold = metal(0xd37936),
    dark = metal(0x121a2c);
  const fire = light(0xff9132),
    ice = light(0x5efff4);
  const station = group(scene, 0, -1.73);
  const deck = group(station);
  // The same orbital structure is seen from above and from inside its central well.
  for (const [radius, height, mat] of [
    [8, 0, steel],
    [6, -0.1, dark],
    [5, -0.08, gold],
    [2, -0.09, steel],
    [1.7, 0.07, dark],
    [1.42, 0.11, steel],
  ] as const) {
    mesh(
      station,
      new T.CylinderGeometry(radius, radius, 0.45, 96, 1, radius === 6),
      mat,
      0,
      height - 0.235,
    );
  }
  for (const [r, y] of [
    [1.2, 0.23],
    [1.62, 0.22],
    [2.05, 0.04],
    [4.6, 0.47],
    [5, 0.5],
    [5.4, 0.54],
    [7.95, 0.1],
    [8.05, -0.49],
  ]) {
    const rim = ring(station, r, 0.035, fire);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = y;
  }
  function radial(
    mat: T.Material,
    n: number,
    r: number,
    y: number,
    w: number,
    h: number,
    d: number,
  ) {
    instanced(deck, new T.BoxGeometry(w, h, d), mat, n, (o, i) => {
      const a = (tau * i) / n;
      o.rotation.y = a;
      o.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
    });
  }
  radial(steel, 24, 7.39, 0.41, 1.79, 0.8, 1.9);
  radial(silver, 48, 6.45, 0.91, 0.79, 0.17, 1.4);
  radial(fire, 48, 6.45, 1, 0.38, 0.027, 0.84);
  radial(dark, 24, 5.8, 0.63, 0.1, 0.22, 2.3);
  radial(gold, 32, 2.04, 0.09, 0.21, 0.09, 0.34);
  radial(fire, 128, 1.85, 0.15, 0.052, 0.025, 0.2);
  // Raised machine galleries behind the assembly platform.
  const gallery = group(station);
  const wall = (
    mat: T.Material,
    count: number,
    levels: number,
    r: number,
    w: number,
    h: number,
    d: number,
    step: number,
  ) => {
    instanced(
      gallery,
      new T.BoxGeometry(w, h, d),
      mat,
      count * levels,
      (o, i) => {
        const a = ((i % count) / (count - 1) - 0.5) * 3.52 + Math.PI;
        o.rotation.y = a;
        o.position.set(
          Math.sin(a) * r,
          0.6 + Math.floor(i / count) * step,
          Math.cos(a) * r,
        );
        if (mat === fire)
          o.scale.x = random(i) > 0.58 ? 0.1 + 0.9 * random(i + 91) : 0;
        if (Math.abs(a - Math.PI) < 0.39 && o.position.y > 1.12) o.scale.x = 0;
        else if (mat !== fire) o.scale.x = 1;
        if (mat === dark) o.scale.y = 0.41 + 0.21 * random(i + 18);
      },
    );
  };
  wall(dark, 39, 1, 6.6, 0.57, 8.4, 1, 1);
  wall(steel, 21, 1, 5.99, 0.22, 4.5, 0.36, 1);
  wall(silver, 52, 4, 5.95, 0.37, 0.09, 0.25, 1.15);
  wall(fire, 155, 8, 5.83, 0.088, 0.06, 0.125, 0.56);
  wall(steel, 52, 4, 6, 0.39, 0.58, 0.24, 1.15);
  wall(steel, 68, 3, 5.66, 0.34, 0.1, 0.78, 1.21);
  wall(dark, 145, 3, 5.54, 0.036, 0.37, 0.055, 1.26);
  wall(gold, 53, 3, 5.26, 0.356, 0.025, 0.02, 1.24);
  radial(silver, 80, 2.84, -0.022, 0.183, 0.08, 1.31);
  radial(dark, 32, 3.94, -0.023, 0.734, 0.12, 1.2);
  radial(steel, 64, 1.4, 0.215, 0.114, 0.09, 0.36);
  radial(silver, 12, 8.15, 0.19, 0.41, 0.37, 1.82);
  radial(steel, 12, 8.39, 0.32, 0.17, 0.37, 2.36);
  radial(fire, 12, 9.53, 0.42, 0.21, 0.09, 0.23);
  const grille = ring(station, 1, 0.028, ice);
  grille.rotation.x = Math.PI / 2;
  grille.position.y = 0.215;
  const reactor = glow(station, 0xff7f17, 9, 1.45, 0, 0.52);
  // Segmented docking rails and conduit banks give the camera a scale cue
  // when it dives from orbit toward the fabricator.
  radial(dark, 80, 2.98, 0.035, 0.096, 0.067, 0.62);
  radial(steel, 80, 2.69, 0.049, 0.11, 0.071, 0.16);
  radial(gold, 40, 3.23, 0.064, 0.036, 0.026, 0.12);
  radial(fire, 32, 4, 0.052, 0.076, 0.04, 0.48);
  const arms = [-1, 1].flatMap((sign) =>
    [-1, 1].map((top) => {
      const joint = group(scene, sign * 3.95, top * 1.27, 0);
      joint.rotation.z = sign === 1 ? Math.PI : 0;
      box(joint, steel, 1.68, 0.36, 0.48, 0.66);
      box(joint, silver, 1.42, 0.18, 0.52, 0.66, 0.18);
      box(joint, fire, 0.94, 0.045, 0.03, 0.67, 0, 0.25);
      const elbow = group(joint, 1.39);
      mesh(
        elbow,
        new T.CylinderGeometry(0.31, 0.31, 0.68, 16),
        dark,
      ).rotation.x = Math.PI / 2;
      ring(elbow, 0.218, 0.034, gold).position.z = 0.35;
      box(elbow, silver, 0.86, 0.21, 0.26, 0.55);
      box(elbow, steel, 0.4, 0.36, 0.38, 1.04);
      box(elbow, ice, 0.035, 0.18, 0.24, 1.25);
      for (const offset of [-1, 1]) {
        box(elbow, gold, 0.44, 0.046, 0.14, 1.26, offset * 0.198);
        box(joint, dark, 0.62, 0.075, 0.09, 0.46, 0.163, offset * 0.272);
        box(joint, gold, 0.26, 0.028, 0.51, 1.08, 0.297);
        for (let i = 0; i < 4; i++)
          box(
            elbow,
            dark,
            0.023,
            0.066,
            0.03,
            0.37 + i * 0.084,
            0.04,
            offset * 0.136,
          );
      }
      glow(elbow, 0x28ffaa, 0.67, 1, 1.28);
      return { sign, top, joint, elbow };
    }),
  );
  const scan = group(scene);
  const ore = mesh(scan, new T.DodecahedronGeometry(1.02, 1), metal(0x465779));
  ore.scale.set(0.9, 1.17, 0.8);
  const lines = mesh(
    ore,
    new T.DodecahedronGeometry(1.022, 1),
    new T.MeshBasicMaterial({
      color: 0x3bffe8,
      wireframe: true,
      transparent: true,
      opacity: 0.22,
    }),
  );
  const beam = group(scan);
  const disc = mesh(
    beam,
    new T.CircleGeometry(1.84, 80),
    new T.MeshBasicMaterial({
      color: 0x45ffe0,
      blending: T.AdditiveBlending,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  disc.rotation.x = -Math.PI / 2;
  ring(beam, 1.85, 0.012, ice).rotation.x = Math.PI / 2;
  glow(beam, 0x00ffe2, 3, 0.65, 0, 0, 1.25).scale.y = 0.3;
  for (let i = 0; i < 5; i++) {
    const contour = ring(beam, 1.53 - 0.07 * i, 0.003, ice);
    contour.rotation.x = Math.PI / 2;
    contour.position.y = (i - 2) * 0.068;
  }
  const source = lamp(beam, 0x38fff5, 4, 0, 0, 1.65);
  lamp(scene, 0xff7024, 5, 0, -1.08, -0.58);
  const forgeLight = lamp(scene, 0xffab35, 5, 0, 1.7, 1.45);
  const dust = sparks(scene, 420, 0xffb45d, 0.078);
  let renderRelic: ReturnType<typeof relic> | undefined;
  return (t: number) => {
    const build = t - (run.forgeAt ?? Infinity);
    const p = smooth(build / 2.23);
    const approach = run.shot.kind === "forge" ? 1 : smooth((t - 0.1) / 1.25);
    const z = 7.3 + (1 - approach) * 13 - p * 0.95;
    camera.position.set(
      (1 - approach) * 7 + Math.sin(t * 0.62) * 0.85,
      1.12 + (1 - approach) * 13 - p * 0.72,
      z,
    );
    camera.lookAt(0, -0.17, 0);
    reactor.material.opacity = 1.7 * (1 - approach);
    deck.rotation.y = 0.083 * t;
    scan.visible = build < 0.5;
    beam.position.y = 0.97 * Math.cos(3.9 * t);
    ore.rotation.set(t * 0.36, t * 0.77, t * 0.12);
    lines.material.opacity = 0.23 + 0.13 * Math.sin(t * 4);
    scan.scale.setScalar(
      0.001 + smooth(approach * 2) * (1 - smooth(build * 2)),
    );
    source.intensity = 4.5 + Math.sin(8 * t);
    if (run.result && build >= 0) {
      if (!renderRelic) {
        renderRelic = relic(scene, run.result.index);
        forgeLight.color.setHex(hues[run.result.index]);
      }
      renderRelic(build, p);
    }
    forgeLight.intensity =
      4 +
      9 * Math.sin(p * Math.PI) +
      7 * Math.exp(-(((build - 2.25) * 6) ** 2));
    for (const { joint, elbow, sign, top } of arms) {
      const pose = sign * top;
      joint.position.x = sign * (3.96 + p ** 4 * 3.65);
      joint.rotation.z =
        (sign === 1 ? Math.PI : 0) +
        pose * (0.21 + 0.11 * Math.sin(t * 3 + top));
      elbow.rotation.z = pose * (0.52 + 0.32 * Math.sin(t * 3.3 + sign));
    }
    dust((i, pos) => {
      const age = (t * (0.49 + random(i) * 0.6) + random(i + 100)) % 1,
        a = random(i + 70) * tau;
      const r = 1.12 + age * (build > 0 && p < 1 ? 2.9 : 0.34);
      pos.setXYZ(
        i,
        r * Math.cos(a),
        build > 0 && p < 1
          ? 0.48 + age * random(i + 20) * 3.5 - age * age * 5
          : -1.48 + age * 0.42,
        r * Math.sin(a),
      );
    });
  };
}
