import type { LocationId, WorldCoords } from "@df/types";
import { t } from "@frontend/i18n/locale";

export const labels = {
  prospect: t("铸造厂勘探"),
  forge: t("神器铸造与发现"),
  attack: t("舰队攻击"),
  support: t("舰队增援"),
  score: t("时空裂隙换分"),
};
export type Kind = keyof typeof labels;
export const kinds = Object.keys(labels) as Kind[];
export type ArtifactIndex = 1 | 4 | 5 | 6;
export type Result = {
  kind: "forge";
  index: ArtifactIndex;
  rarity: number;
  id: number;
};
export type Notice = { planet: LocationId } & (
  | { kind: "prospect" }
  | Result
  | { kind: "attack" | "support"; energy: number }
  | {
      kind: "score";
      hash?: string;
      material: number;
      amount: bigint;
      points: bigint;
    }
);
export type Shot = Notice & {
  target?: WorldCoords;
  radius?: number;
  preview?: boolean;
};
export type Playback = {
  shot: Shot;
  /** Seconds in the 3D scene, excluding the camera approach. */
  time: number;
  result?: Result;
  forgeAt?: number;
  closeAfterScan?: boolean;
  closing: boolean;
};
export function duration(run: Playback) {
  if (run.closeAfterScan) return 3.5;
  if (run.forgeAt !== undefined) return run.forgeAt + 4.35;
  switch (run.shot.kind) {
    case "prospect":
      return run.shot.preview ? 4 : 12;
    case "attack":
    case "support":
      return 3.45;
    default:
      return 4.65;
  }
}

// One synchronous admission point for chain updates, fleet arrivals and previews.
// Events that lose the slot are never queued. Remember an ignored prospect so
// its later discovery cannot interrupt a different factory, even after release.
export class Director {
  current?: Playback;
  private scored = new Set<string>();
  private ignored = new Set<LocationId>();
  private remember(planet: LocationId) {
    this.ignored.add(planet);
    if (this.ignored.size > 2048)
      this.ignored.delete(this.ignored.values().next().value!);
  }
  offer(shot: Shot, enabled: boolean, available = true) {
    const active = this.current;
    if (!shot.preview) {
      if (shot.kind === "score" && shot.hash) {
        if (this.scored.has(shot.hash)) return;
        this.scored.add(shot.hash);
        if (this.scored.size > 256)
          this.scored.delete(this.scored.values().next().value!);
      }
      if (shot.kind === "prospect") {
        this.ignored.delete(shot.planet);
        if (active || !available) this.remember(shot.planet);
      }
      if (shot.kind === "forge") {
        if (this.ignored.delete(shot.planet)) return;
        if (
          active?.shot.kind === "prospect" &&
          !active.shot.preview &&
          active.shot.planet === shot.planet &&
          !active.result &&
          !active.closing
        ) {
          if (enabled && available) {
            active.result = shot;
            active.forgeAt = Math.max(2.25, active.time);
          } else active.closeAfterScan = true;
          return;
        }
      }
    }
    if (active || !available || !enabled) return;
    const run: Playback = { shot, time: 0, closing: false };
    if (shot.kind === "forge") {
      run.result = shot;
      run.forgeAt = 0.25;
    }
    this.current = run;
    return run;
  }
  skip(run: Playback) {
    if (this.current !== run) return;
    if (run.shot.kind === "prospect" && !run.shot.preview && !run.result)
      this.remember(run.shot.planet);
    run.closing = true;
  }
  release(run: Playback) {
    if (this.current === run) this.current = undefined;
  }
}

export function previewShot(kind: Kind, index: ArtifactIndex): Shot {
  const base = { planet: "" as LocationId, preview: true };
  if (kind === "score")
    return { ...base, kind, material: 1, amount: 120000n, points: 12600000n };
  if (kind === "forge") return { ...base, kind, index, id: 0, rarity: 4 };
  if (kind === "prospect") return { ...base, kind };
  return { ...base, kind, energy: 2400 };
}
