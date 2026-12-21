// 短音效用 Web Audio 播放。HTML 音频读这些 ogg 时一直拿不到时长，Howler 就不会出声。

let context: AudioContext | undefined;
const buffers = new Map<string, Promise<AudioBuffer | undefined>>();

export function audioContext(): AudioContext {
  if (!context) {
    const ctx = new AudioContext();
    context = ctx;
    // 首次点击时解锁，避免进入星图后第一下悬停要等设备启动。
    if (ctx.state === "suspended") {
      document.addEventListener(
        "click",
        () => {
          if (ctx.state === "suspended") void ctx.resume();
        },
        { capture: true, once: true },
      );
    }
  }
  return context;
}

export function loadBuffer(src: string): Promise<AudioBuffer | undefined> {
  const cached = buffers.get(src);
  if (cached) return cached;

  const pending = fetch(src)
    .then((response) => {
      if (!response.ok) throw new Error(response.statusText);
      return response.arrayBuffer();
    })
    .then((bytes) => audioContext().decodeAudioData(bytes.slice(0)))
    .catch(() => {
      // 失败不缓存，下一次点击可以再拉一次。
      buffers.delete(src);
      return undefined;
    });
  buffers.set(src, pending);
  return pending;
}

export function preloadEffect(src: string): void {
  void loadBuffer(src);
}

export const PLANET_EXPLOSION = "/sounds/event-bombDestroy.mp3";

// The pressure wave and debris outlast the flash. Keep a single voice and
// let a later detonation fade the previous rumble rather than summing peaks.
let explosion: { source: AudioBufferSourceNode; gain: GainNode } | undefined;
let generation = 0;

export function setExplosionVolume(volume: number) {
  if (volume <= 0) generation++;
  const active = explosion;
  if (!active) return;
  const now = active.source.context.currentTime;
  active.gain.gain.setTargetAtTime(
    Math.max(0, Math.min(1, volume)),
    now,
    0.025,
  );
  if (volume <= 0) {
    active.source.stop(now + 0.12);
    explosion = undefined;
  }
}

export function playExplosion(volume: number): void {
  if (volume <= 0 || typeof AudioContext === "undefined") return;
  const ctx = audioContext();
  const token = ++generation;
  const start = ctx.currentTime;
  void Promise.all([ctx.resume(), loadBuffer(PLANET_EXPLOSION)])
    .then(([, buffer]) => {
      const late = ctx.currentTime - start;
      if (
        !buffer ||
        ctx.state !== "running" ||
        token !== generation ||
        late > 1.2
      )
        return;
      if (explosion) {
        explosion.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.035);
        explosion.source.stop(ctx.currentTime + 0.18);
      }
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = buffer;
      gain.gain.value = Math.min(1, volume);
      source.connect(gain).connect(ctx.destination);
      explosion = { source, gain };
      source.onended = () => {
        if (explosion?.source === source) explosion = undefined;
        source.disconnect();
        gain.disconnect();
      };
      source.start(0, Math.min(0.4, late));
    })
    .catch(() => {
      /* Audio playback may be blocked before the first user gesture. */
    });
}

export function playEffect(
  src: string,
  volume: number,
  maxDelayMs = Infinity,
  playbackRate = 1,
): void {
  if (volume <= 0) return;
  const requested = performance.now();
  const ctx = audioContext();
  // 第一次要在用户点击里 resume，之后定时器里的到达音才能放。
  void Promise.all([ctx.resume(), loadBuffer(src)]).then(([_, buffer]) => {
    // 浏览器解锁音频或首次下载较慢时，不要补播积压的悬停声和齿轮声。
    if (
      !buffer ||
      ctx.state !== "running" ||
      performance.now() - requested > maxDelayMs
    )
      return;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.playbackRate.value = playbackRate;
    gain.gain.value = Math.min(1, volume);
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start();
  });
}
