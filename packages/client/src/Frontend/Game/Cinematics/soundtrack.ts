import {
  audioContext,
  loadBuffer,
  preloadEffect,
} from "@backend/GameLogic/effectSound";

import type { Playback } from "./director";

export function sceneAudio(run: Playback) {
  // Planet destruction uses its own longer sound, including when animation is off.
  if (run.closing || run.shot.kind === "bombDestroy") return;
  if (run.result && run.forgeAt !== undefined && run.time >= run.forgeAt)
    return {
      name: "forge-" + run.result.index,
      offset: run.time - run.forgeAt,
    };
  if (run.shot.kind !== "forge")
    return { name: run.shot.kind, offset: run.time };
}

// The animation clock can pause during shader compilation or while waiting for a result.
export function soundtrack(run: Playback) {
  let current: string | undefined;
  let source: AudioBufferSourceNode | undefined;
  let buffer: AudioBuffer | undefined;
  let gain: GainNode | undefined;
  let started = 0;
  function stop() {
    if (source && gain) {
      const t = source.context.currentTime;
      gain.gain.setTargetAtTime(0, t, 0.009);
      source.stop(t + 0.045);
    }
    source = gain = undefined;
  }
  return {
    prepare(volume: number) {
      if (volume > 0 && typeof AudioContext !== "undefined") {
        const shot = run.shot;
        preloadEffect(
          "/sounds/event-" +
            (shot.kind === "forge" ? "forge-" + shot.index : shot.kind) +
            ".mp3",
        );
      }
    },
    update(volume: number) {
      const cue =
        volume > 0 && typeof AudioContext !== "undefined"
          ? sceneAudio(run)
          : undefined;
      if (current !== cue?.name) {
        stop();
        current = cue?.name;
        buffer = undefined;
        if (cue) {
          const ctx = audioContext();
          if (ctx.state === "suspended") void ctx.resume().catch(() => {});
          void loadBuffer("/sounds/event-" + cue.name + ".mp3").then(
            (decoded) => {
              if (current === cue.name) buffer = decoded;
            },
          );
        }
      }
      if (!cue || !buffer) return;
      const ctx = audioContext();
      if (ctx.state !== "running" || cue.offset >= buffer.duration) return;
      if (!source || Math.abs(ctx.currentTime - started - cue.offset) > 0.18) {
        stop();
        source = ctx.createBufferSource();
        source.buffer = buffer;
        gain = ctx.createGain();
        gain.gain.value = volume;
        source.connect(gain).connect(ctx.destination);
        started = ctx.currentTime - cue.offset;
        source.start(0, cue.offset);
      } else if (gain && gain.gain.value !== volume) gain.gain.value = volume;
    },
    stop,
  };
}
