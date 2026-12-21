import type { LocationId, WorldCoords } from "@df/types";
import { t } from "@frontend/i18n/locale";

export const labels = {
  prospect: t("铸造厂勘探"),
  forge: t("神器铸造与发现"),
  attack: t("舰队攻击"),
  support: t("舰队增援"),
  bloom: t("布隆过滤器充能"),
  wormhole: t("虫洞 · 连接"),
  cannonCharge: t("加农炮 · 充能"),
  cannonArm: t("加农炮 · 就绪"),
  cannonFire: t("加农炮 · 出航"),
  bombCharge: t("粉红炸弹 · 充能"),
  bombLaunch: t("粉红炸弹 · 发射"),
  bombArrival: t("粉红炸弹 · 抵达"),
  bombDestroy: t("粉红炸弹 · 摧毁"),
  score: t("时空裂隙换分"),
};
export type Kind = keyof typeof labels;
export const kinds = Object.keys(labels) as Kind[];
export type CannonKind = Extract<Kind, `cannon${string}`>;
export function isCannonKind(kind: Kind): kind is CannonKind {
  return kind.startsWith("cannon");
}
export type BombKind = Extract<Kind, `bomb${string}`>;
export function isBombKind(kind: Kind): kind is BombKind {
  return kind.startsWith("bomb");
}
export function onMap(kind: Kind) {
  return (
    kind === "attack" ||
    kind === "support" ||
    kind === "wormhole" ||
    kind === "bloom" ||
    isCannonKind(kind) ||
    isBombKind(kind)
  );
}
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
  | { kind: "attack"; energy: number; kills?: number }
  | { kind: "support"; energy: number }
  | { kind: "bloom" }
  | { kind: "wormhole" }
  | { kind: CannonKind; heading?: number; destination?: WorldCoords }
  | {
      kind: "bombCharge" | "bombLaunch";
      id: number;
      heading?: number;
      destination?: WorldCoords;
    }
  | { kind: "bombArrival" | "bombDestroy" }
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
      return run.shot.kills ? 4.9 : 3.45;
    case "cannonCharge":
      return 2.7;
    case "cannonArm":
      return 1.7;
    case "cannonFire":
      return 2.35;
    case "bombCharge":
      return 3.4;
    case "bombLaunch":
      return 1.85;
    case "bombArrival":
      return 1.65;
    case "bombDestroy":
      return 3.6;
    case "bloom":
      return 3.8;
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
    // A fast launch can arrive before its muzzle flash fades. Never hide
    // a confirmed destruction behind its own preceding map effect.
    const replace =
      !shot.preview &&
      (isBombKind(shot.kind) || isCannonKind(shot.kind)) &&
      active &&
      onMap(active.shot.kind) &&
      (shot.kind === "bombDestroy" || active.shot.kind !== "bombDestroy");
    if ((active && !replace) || !available || !enabled) return;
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
  if (kind === "bombCharge" || kind === "bombLaunch")
    return { ...base, kind, id: 0, heading: -0.45 };
  if (kind === "bombArrival" || kind === "bombDestroy")
    return { ...base, kind };
  if (isCannonKind(kind)) return { ...base, kind, heading: -0.35 };
  if (kind === "wormhole") return { ...base, kind };
  if (kind === "bloom") return { ...base, kind };
  if (kind === "prospect") return { ...base, kind };
  if (kind === "attack")
    return { ...base, kind, energy: 300000, kills: 235235 };
  return { ...base, kind, energy: 2400 };
}
