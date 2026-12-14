import * as T from "three";

import type { Playback } from "./director";
import { fleet } from "./fleet";
import { foundry } from "./foundry";
import { rift } from "./rift";
import { dispose, illuminate, sky } from "./space";

export function stage(canvas: HTMLCanvasElement, run: Playback) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: false,
    antialias: true,
    powerPreference: "high-performance",
  });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(40, 1, 0.08, 140);
  scene.background = new T.Color(0x040716);
  illuminate(scene);
  sky(scene);
  const kind = run.shot.kind;
  let step: (time: number) => void;
  if (run.shot.kind === "score") step = rift(scene, camera, run.shot.material);
  else if (kind === "attack" || kind === "support")
    step = fleet(scene, camera, kind === "support");
  else step = foundry(scene, camera, run);
  function resize() {
    const w = Math.max(canvas.clientWidth, 1),
      h = Math.max(canvas.clientHeight, 1);
    camera.aspect = w / h;
    camera.fov =
      (2 *
        Math.atan(Math.tan(Math.PI / 9) * Math.max(1, 1.31 / camera.aspect)) *
        180) /
      Math.PI;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5, 1920 / w, 1280 / h));
    renderer.setSize(w, h, false);
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  return {
    draw(t: number) {
      step(t);
      renderer.render(scene, camera);
    },
    dispose() {
      observer.disconnect();
      dispose(scene);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
