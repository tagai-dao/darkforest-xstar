import * as T from "three";

export const tau = Math.PI * 2;
export function smooth(x: number) {
  const k = T.MathUtils.clamp(x, 0, 1);
  return k * k * (3 - 2 * k);
}
export function random(i: number) {
  const h = Math.sin(341.57 * i + 53.68) * 43758.5453;
  return h - Math.floor(h);
}
export function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  parent.add(g);
  g.position.set(x, y, z);
  return g;
}
export function mesh(
  parent: T.Object3D,
  geometry: T.BufferGeometry,
  material: T.Material,
  x = 0,
  y = 0,
  z = 0,
) {
  const m = new T.Mesh(geometry, material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
export function light(color: number) {
  return new T.MeshBasicMaterial({ color, side: T.DoubleSide });
}
export function metal(color: number, gloss = 75) {
  return new T.MeshPhongMaterial({
    color,
    specular: 0x98acbf,
    shininess: gloss,
    flatShading: true,
    side: T.DoubleSide,
  });
}
export function ring(
  parent: T.Object3D,
  r: number,
  tube: number,
  m: T.Material,
  arc = tau,
) {
  const torus = mesh(
    parent,
    new T.TorusGeometry(
      r,
      tube,
      10,
      Math.max(9, Math.ceil((96 * arc) / tau)),
      arc,
    ),
    m,
  );
  return torus;
}
export function line(
  parent: T.Object3D,
  points: T.Vector3[],
  r: number,
  m: T.Material,
) {
  return mesh(
    parent,
    new T.TubeGeometry(new T.CatmullRomCurve3(points), 40, r, 6, false),
    m,
  );
}
export function glow(
  parent: T.Object3D,
  color: number,
  size: number,
  opacity = 1,
  x = 0,
  y = 0,
  z = 0,
) {
  const s = new T.Sprite(
    new T.SpriteMaterial({
      map: halo(),
      color,
      transparent: true,
      opacity,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  s.position.set(x, y, z);
  s.scale.setScalar(size);
  parent.add(s);
  return s;
}
let gradient: T.CanvasTexture | undefined;
function halo() {
  if (gradient) return gradient;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d")!;
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [r, a] of [
    [0, 1],
    [0.08, 0.72],
    [0.2, 0.34],
    [0.4, 0.13],
    [0.72, 0.034],
    [1, 0],
  ]) {
    g.addColorStop(r, `rgba(255,255,255,${a})`);
  }
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  gradient = new T.CanvasTexture(canvas);
  return gradient;
}
export function box(
  parent: T.Object3D,
  mat: T.Material,
  w: number,
  h: number,
  d: number,
  x = 0,
  y = 0,
  z = 0,
) {
  return mesh(parent, new T.BoxGeometry(w, h, d), mat, x, y, z);
}
export function lamp(
  parent: T.Object3D,
  color: number,
  intensity: number,
  x: number,
  y: number,
  z: number,
) {
  const l = new T.PointLight(color, intensity, 14);
  l.position.set(x, y, z);
  parent.add(l);
  return l;
}
export function instanced(
  parent: T.Object3D,
  geometry: T.BufferGeometry,
  mat: T.Material,
  count: number,
  place: (o: T.Object3D, i: number) => void,
) {
  const batch = new T.InstancedMesh(geometry, mat, count);
  const o = new T.Object3D();
  for (let i = 0; i < count; i++) {
    place(o, i);
    o.updateMatrix();
    batch.setMatrixAt(i, o.matrix);
  }
  parent.add(batch);
  return batch;
}
export function sparks(
  parent: T.Object3D,
  count: number,
  color: number,
  size: number,
) {
  const geometry = new T.BufferGeometry();
  const p = new T.BufferAttribute(new Float32Array(3 * count), 3);
  geometry.setAttribute("position", p);
  const material = new T.PointsMaterial({
    color,
    size,
    map: halo(),
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const points = new T.Points(geometry, material);
  points.frustumCulled = false;
  parent.add(points);
  return (fn: (i: number, p: T.BufferAttribute) => void) => {
    for (let i = 0; i < count; i++) fn(i, p);
    p.needsUpdate = true;
  };
}
export function illuminate(scene: T.Scene) {
  const key = new T.DirectionalLight(0xfff0d8, 2.9);
  key.position.set(-5, 7, 3);
  const rim = new T.DirectionalLight(0x80c3ff, 4.6);
  rim.position.set(3, 2, -4);
  scene.add(new T.HemisphereLight(0xc5d8ff, 0x705594, 1.05), key, rim);
}
export function sky(scene: T.Scene) {
  const mat = new T.MeshBasicMaterial({ color: 0x786ab0 });
  mat.side = T.BackSide;
  const dome = mesh(scene, new T.SphereGeometry(58, 64, 36), mat);
  dome.rotation.y = 1.69;
  const texture = new T.TextureLoader().load("/lobby-nebula.webp");
  texture.colorSpace = T.SRGBColorSpace;
  texture.repeat.set(2.65, 2.25);
  texture.offset.set(-0.77, -0.59);
  texture.wrapS = texture.wrapT = T.MirroredRepeatWrapping;
  mat.map = texture;
  dome.rotation.z = 0.18;
  const stars = sparks(scene, 4700, 0xcadfff, 0.12);
  stars((i, p) =>
    p.setXYZ(
      i,
      (random(i) - 0.5) * 92,
      (random(i + 53) - 0.5) * 58,
      -11 - random(i + 173) * 34,
    ),
  );
}
export function dispose(root: T.Object3D) {
  const materials = new Set<T.Material>();
  const geometries = new Set<T.BufferGeometry>();
  root.traverse((o) => {
    if (o instanceof T.InstancedMesh) o.dispose();
    if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Sprite) {
      if (!(o instanceof T.Sprite)) geometries.add(o.geometry);
      if (Array.isArray(o.material))
        o.material.forEach((m) => materials.add(m));
      else materials.add(o.material);
    }
  });
  for (const m of materials) {
    if ("map" in m && m.map instanceof T.Texture && m.map !== gradient)
      m.map.dispose();
    m.dispose();
  }
  for (const g of geometries) g.dispose();
}
