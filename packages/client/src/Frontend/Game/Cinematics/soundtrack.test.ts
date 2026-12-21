import { audioContext, loadBuffer } from "@backend/GameLogic/effectSound";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Director, previewShot } from "./director";
import { sceneAudio, soundtrack } from "./soundtrack";

vi.mock("@backend/GameLogic/effectSound", () => ({
  audioContext: vi.fn(),
  loadBuffer: vi.fn(),
  preloadEffect: vi.fn(),
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
describe("cinematic audio", () => {
  it("leaves the single planet explosion voice running beyond the animation", () => {
    const run = new Director().offer(previewShot("bombDestroy", 1), true)!;
    expect(sceneAudio(run)).toBeUndefined();
  });
  it.each([1, 4, 5, 6] as const)(
    "switches the scan to forge %i only at assembly",
    (index) => {
      const director = new Director();
      const run = director.offer(
        { ...previewShot("prospect", 1), preview: false },
        true,
      )!;
      director.offer({ ...previewShot("forge", index), preview: false }, true);
      run.time = 2;
      expect(sceneAudio(run)).toEqual({ name: "prospect", offset: 2 });
      run.time = 2.75;
      expect(sceneAudio(run)).toEqual({ name: "forge-" + index, offset: 0.5 });
      director.skip(run);
      expect(sceneAudio(run)).toBeUndefined();
    },
  );
  it.each([
    "support",
    "attack",
    "score",
    "bloom",
    "cannonCharge",
    "cannonArm",
    "cannonFire",
    "bombCharge",
    "bombLaunch",
    "bombArrival",
  ] as const)("syncs delayed %s playback and stops on mute", async (kind) => {
    vi.stubGlobal("AudioContext", class {});
    const run = new Director().offer(previewShot(kind, 1), true)!;
    const source = {
      start: vi.fn(),
      stop: vi.fn(),
      connect: () => ({ connect: vi.fn() }),
      context: { currentTime: 2 },
    };
    vi.mocked(audioContext).mockReturnValue({
      state: "running",
      currentTime: 2,
      createBufferSource: () => source,
      createGain: () => ({ gain: { setTargetAtTime: vi.fn() } }),
    } as unknown as AudioContext);
    vi.mocked(loadBuffer).mockResolvedValue({ duration: 4 } as AudioBuffer);
    const audio = soundtrack(run);
    audio.update(0);
    expect(loadBuffer).not.toHaveBeenCalled();
    audio.update(0.4);
    expect(loadBuffer).toHaveBeenCalledWith("/sounds/event-" + kind + ".mp3");
    await Promise.resolve();
    run.time = 0.42;
    audio.update(0.4);
    audio.update(0.4);
    expect(source.start).toHaveBeenCalledTimes(1);
    expect(source.start).toHaveBeenCalledWith(0, 0.42);
    audio.update(0);
    expect(source.stop).toHaveBeenCalledOnce();
  });
});
