import * as T from "three";

import {
  box,
  glow,
  group,
  light,
  line,
  mesh,
  metal,
  random,
  ring,
  smooth,
  sparks,
  tau,
} from "./space";

function cruiser(parent: T.Object3D, ally: boolean) {
  const ship = group(parent);
  const hull = metal(ally ? 0xe4f3ff : 0x515e76),
    carbon = metal(0x161d31),
    engine = ally ? 0x18ffdc : 0xff6427;
  const spine = mesh(ship, new T.OctahedronGeometry(1), hull);
  spine.scale.set(1.18, 0.2, 0.29);
  const cockpit = mesh(ship, new T.OctahedronGeometry(1), carbon, 0.31, 0.095);
  cockpit.scale.set(0.45, 0.135, 0.17);
  for (const sign of [-1, 1]) {
    const wing = mesh(
      ship,
      new T.OctahedronGeometry(1),
      hull,
      -0.19,
      0,
      sign * 0.44,
    );
    wing.scale.set(0.97, 0.1, 0.27);
    wing.rotation.y = sign * 0.56;
    box(ship, carbon, 0.89, 0.18, 0.22, -0.51, 0, sign * 0.29);
    box(ship, light(engine), 0.07, 0.095, 0.15, -0.97, 0, sign * 0.29);
    const fin = mesh(
      ship,
      new T.OctahedronGeometry(1),
      hull,
      -0.63,
      0.15,
      sign * 0.34,
    );
    fin.scale.set(0.29, 0.31, 0.05);
    fin.rotation.z = 0.65;
    glow(ship, engine, 0.96, 1.43, -1, 0, sign * 0.29);
    const plume = mesh(
      ship,
      new T.ConeGeometry(0.054, 3.2, 10),
      light(engine),
      -2.59,
      0,
      sign * 0.29,
    );
    plume.rotation.z = Math.PI / 2;
    glow(ship, engine, 3, 0.76, -2, 0, sign * 0.29).scale.y = 0.24;
  }
  return ship;
}

export function fleet(
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  ally: boolean,
) {
  const earth = group(scene, 1.41, -0.55, -1.28);
  const map = new T.TextureLoader().load("/lobby-ocean.webp");
  map.colorSpace = T.SRGBColorSpace;
  const sphere = mesh(
    earth,
    new T.SphereGeometry(2.34, 96, 64),
    new T.MeshPhongMaterial({
      map,
      emissive: 0x06142a,
      specular: 0x263754,
      shininess: 28,
    }),
  );
  const air = mesh(
    earth,
    new T.SphereGeometry(2.358, 72, 44),
    new T.ShaderMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `varying float rim; void main(){
 vec4 v=modelViewMatrix*vec4(position,1.);
 rim=1.-max(0.,dot(normalMatrix*normal,normalize(-v.xyz)));
 gl_Position=projectionMatrix*v;}`,
      fragmentShader: `varying float rim;void main(){gl_FragColor=vec4(.26,.66,1.,pow(rim,3.));}`,
    }),
  );
  air.renderOrder = 1;
  const impact = new T.Vector3(-1.49, 0.87, 1.66)
    .normalize()
    .multiplyScalar(2.44);
  const color = ally ? 0x57ffe1 : 0xff842c;
  const ships = Array.from({ length: 6 }, (_, i) => {
    const ship = cruiser(scene, ally);
    return (t: number) => {
      const u = smooth((t - i * 0.084) / 2.92);
      ship.scale.setScalar((0.96 - 0.105 * i) * (1 - 0.59 * u));
      ship.position.set(
        -3.9 - i * 0.42 + u * (ally ? 6.7 : 2.62),
        0.08 +
          (0.65 - i * 0.28) * 1.8 +
          (ally ? 1.34 * Math.sin(u * 2.96) : -0.19),
        1.89 - i * 0.51 - 1.8 * u,
      );
      ship.rotation.set(
        0.35 + Math.sin(u * 5 + i) * 0.28,
        0.52,
        ally ? Math.cos(u * 3.29) * 0.43 : 0.08,
      );
    };
  });
  const burst = group(earth, impact.x, impact.y, impact.z);
  burst.quaternion.setFromUnitVectors(
    new T.Vector3(0, 0, 1),
    impact.clone().normalize(),
  );
  const flash = glow(burst, color, 2.8, 0);
  const dust = sparks(burst, 320, color, 0.088);
  const paths = group(earth);
  const arcs = [
    new T.Vector3(-0.31, 1.38, 1.91),
    new T.Vector3(0.74, 0.38, 2.22),
    new T.Vector3(-0.41, -0.52, 2.3),
  ];
  const traces = arcs.map((point, i) => {
    const start = new T.Vector3(-5.7, 1.04 - i * 1.27, 1.7);
    const end = ally ? point : impact;
    const trace = line(
      paths,
      [
        start,
        new T.Vector3(-3, ally ? 2.68 - i * 0.61 : 1.05 - i * 0.39, 1.91),
        end,
      ],
      ally ? 0.012 : 0.026,
      light(color),
    );
    const mark = group(paths, end.x, end.y, end.z);
    mark.quaternion.setFromUnitVectors(
      new T.Vector3(0, 0, 1),
      end.clone().normalize(),
    );
    ring(mark, 0.23, 0.015, light(color));
    ring(mark, 0.37, 0.009, light(color));
    glow(mark, color, 1.3, 1.1);
    return (u: number) => {
      const n = trace.geometry.index!.count;
      const travel = smooth(u * 2.3 - i * 0.15),
        fade = smooth((u - 0.55) * 2.4);
      trace.geometry.setDrawRange(
        Math.floor((fade * n) / 3) * 3,
        Math.max(0, Math.floor(((travel - fade) * n) / 3) * 3),
      );
      mark.scale.setScalar(
        (ally ? 1 : 0) *
          smooth((travel - 0.91) * 12) *
          (1 + 0.25 * Math.sin(u * 14)),
      );
    };
  });
  const shield = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      u: { value: 0 },
      origin: { value: impact },
      tint: { value: new T.Color(color) },
    },
    vertexShader: `varying vec3 p; void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 p;uniform vec3 origin,tint;uniform float u;
  void main(){
  float d=distance(p,origin);
  vec2 q=p.xy*5.+p.z*vec2(.33,.16);
  vec2 s=vec2(1.,1.73205);vec2 a=mod(q,s)-s*.5,b=mod(q+s*.5,s)-s*.5;
  vec2 h=abs(dot(a,a)<dot(b,b)?a:b);
  float edge=smoothstep(.43,.5,max(h.x,dot(h,vec2(.5,.866))));
  float wave=exp(-abs(d-3.65*u)*4.);
  gl_FragColor=vec4(tint+vec3(.18,.06,0.),(.11+edge)*(wave+.6*exp(-d))*sin(u*3.14159));
  }`,
  });
  const surface = mesh(earth, new T.SphereGeometry(2.44, 84, 52), shield);
  surface.visible = !ally;
  return (t: number) => {
    const u = smooth((t - 1.03) / 2.26),
      hit = smooth((t - 1.69) / 1.46);
    camera.position.set(-0.32 + 0.75 * u, 0.79 + u * 0.5, 8.49 - u * 3.76);
    camera.lookAt(0.1 + 0.28 * u, 0.17 + u * 0.36, 0);
    sphere.rotation.y = -0.82 + 0.083 * t;
    ships.forEach((step) => step(t));
    traces.forEach((step) => step(u));
    shield.uniforms.u.value = hit;
    flash.material.opacity = ally
      ? 0
      : Math.sin(Math.pow(hit, 0.48) * Math.PI) * 1.56;
    dust((i, p) => {
      const a = random(i) * tau,
        r = hit * random(i + 33) * 2;
      p.setXYZ(
        i,
        Math.cos(a) * r,
        Math.sin(a) * r,
        ally || hit <= 0 ? 20 : hit * (random(i + 7) * 3 - 1.5) - hit ** 4 * 4,
      );
    });
  };
}
