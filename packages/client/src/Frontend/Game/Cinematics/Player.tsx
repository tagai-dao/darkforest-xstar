import { CONTRACT_PRECISION } from "@df/constants";
import { t } from "@frontend/i18n/locale";
import { useEffect, useRef } from "react";
import styled from "styled-components";

import {
  ownedArtifactName,
  ownedArtifactRarity,
} from "../../Components/ownedArtifacts";
import { DFZIndex } from "../../Utils/constants";
import { materialNames } from "../../Utils/materialColor";
import Viewport from "../Viewport";
import { duration, type Playback } from "./director";
import { soundtrack } from "./soundtrack";
import type { stage as renderStage } from "./stage";

const Frame = styled.div`
  position: fixed;
  inset: 0;
  z-index: ${DFZIndex.TooltipPopup + 5};
  overflow: hidden;
  isolation: isolate;
  font-family: system-ui, "PingFang SC", sans-serif;
  color: #f2fbff;
  touch-action: none;
  canvas,
  .veil {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  .veil {
    background: linear-gradient(
        #020715b5,
        transparent 21%,
        transparent 61%,
        #030917eb
      ),
      radial-gradient(ellipse, transparent 42%, #02081e59);
  }
  .copy {
    position: absolute;
    bottom: 6%;
    left: 5%;
    right: 4%;
    text-align: left;
    text-shadow: 0 2px 12px #030615;
  }
  .copy small,
  .tag {
    font:
      600 12px/1.5 ui-monospace,
      monospace;
    letter-spacing: 0.16em;
    color: #86ffe3;
  }
  .tag {
    position: absolute;
    left: 5%;
    top: 5%;
    padding-top: 7px;
  }
  h2 {
    font-size: clamp(24px, 3.1vw, 45px);
    letter-spacing: 0.08em;
    margin: 4px 0 6px;
    font-weight: 650;
    line-height: 1.25;
    color: #f8fbff;
  }
  .detail {
    font-size: clamp(13px, 1.15vw, 17px);
    color: #c3d9f2;
    letter-spacing: 0.055em;
  }
  button {
    position: absolute;
    right: 4%;
    top: 5%;
    background: #090e25bb;
    padding: 8px 16px;
    color: #e3eafe;
    border: 1px solid #91b7db70;
    border-radius: 24px;
    cursor: pointer;
    font: 14px system-ui;
  }
  button:hover,
  button:focus-visible {
    color: #83ffe3;
    border-color: currentColor;
  }
  .reward {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    pointer-events: none;
    font: bold clamp(30px, 9vw, 136px) / 1.1 system-ui;
    letter-spacing: -0.035em;
    color: #ffdf8e;
    text-shadow:
      0 3px #ad7331,
      0 6px #714019,
      0 12px 26px #12091f,
      0 0 44px #ffbb4ca8;
    white-space: nowrap;
  }
`;
const units = (raw: bigint) => {
  const scale = BigInt(CONTRACT_PRECISION);
  const fraction = (raw % scale).toString().padStart(3, "0").replace(/0+$/, "");
  return (
    (raw / scale).toLocaleString("en-US") + (fraction ? "." + fraction : "")
  );
};
function captions(run: Playback) {
  const { shot, time, result } = run;
  const age = time - (run.forgeAt ?? Infinity);
  if (result && age >= 0) {
    const name = ownedArtifactName(result.index, 0);
    return age < 2.23
      ? ["03   /   FORGE", t("正在铸造"), t("组装神器核心")]
      : [
          "04   /   DISCOVERY",
          name,
          ownedArtifactRarity(result.rarity) +
            "  ·  " +
            (shot.preview ? t("神器展示") : t("发现神器  #") + result.id),
        ];
  }
  if (shot.kind === "score") {
    const detail = materialNames[shot.material] + "  ×  " + units(shot.amount);
    const phase = [0.72, 1.76, 3.24].filter((at) => time >= at).length;
    return [
      "RIFT   /   EXTRACTION",
      [t("聚焦时空裂隙"), t("材料打包"), t("裂隙转化"), t("分数到账")][phase],
      detail,
    ];
  }
  if (shot.kind === "attack" || shot.kind === "support") {
    const attack = shot.kind === "attack";
    return [
      attack ? "FLEET   /   IMPACT" : "FLEET   /   SUPPORT",
      attack ? t("舰队攻击") : t("舰队增援"),
      t("抵达能量  ") +
        shot.energy.toLocaleString("zh-CN", { maximumFractionDigits: 2 }),
    ];
  }
  return time < 1.12
    ? ["01   /   FOUNDRY", t("聚焦铸造厂"), t("进入中央炉井")]
    : [
        "02   /   PROSPECT",
        t("正在勘探"),
        shot.preview || run.closeAfterScan
          ? t("扫描矿石结构")
          : t("等待链上发现结果"),
      ];
}

export function Player({
  volume,
  run,
  skip,
  done,
}: {
  volume: number;
  run: Playback;
  skip: () => void;
  done: () => void;
}) {
  const level = useRef(volume);
  level.current = volume;
  const canvas = useRef<HTMLCanvasElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const code = useRef<HTMLElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  const reward = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = screen.current!,
      surface = canvas.current!;
    const view = run.shot.target ? Viewport.instance : undefined;
    const original = view?.getViewportPosition();
    const width = view?.widthInWorldUnits ?? 1;
    const target = run.shot.target;
    const endWidth = Math.min(
      width,
      Math.max(
        2,
        (run.shot.radius ?? 1) *
          5.6 *
          (view ? Math.max(1, view.viewportWidth / view.viewportHeight) : 1),
      ),
    );
    const smooth = (value: number) => {
      const p = Math.max(0, Math.min(1, value));
      return p * p * (3 - 2 * p);
    };
    let stopped = false,
      frame = 0,
      last = 0,
      elapsed = 0,
      closingAt: number | undefined,
      fadeStart = 1;
    let stage: ReturnType<typeof renderStage> | undefined;
    const audio = soundtrack(run);
    audio.prepare(level.current);
    const approach = view && target ? 0.85 : 0;
    const move = (k: number) => {
      if (!view || !original || !target || view !== Viewport.instance) return;
      const travel = smooth(k * 1.32);
      const zoom = smooth((k - 0.28) / 0.72);
      view.focus(
        {
          x: original.x + (target.x - original.x) * travel,
          y: original.y + (target.y - original.y) * travel,
        },
        width * (endWidth / width) ** zoom,
      );
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        skip();
      }
      e.stopPropagation();
    };
    const hidden = () => {
      if (document.hidden) {
        skip();
        done();
      }
    };
    const fail = (error: unknown) => {
      if (!stopped) {
        console.warn("Cinematic ended", error);
        done();
      }
    };
    const draw = (now: number) => {
      if (stopped) return;
      try {
        if (last) elapsed += Math.min(0.12, (now - last) / 1000);
        last = now;
        const k = smooth(elapsed / (approach || 0.001));
        run.time = Math.max(0, elapsed - approach);
        if (run.time >= duration(run)) run.closing = true;
        if (run.closing && closingAt === undefined) {
          closingAt = elapsed;
          fadeStart = k;
        }
        const fade =
          closingAt === undefined
            ? 1
            : 1 - smooth((elapsed - closingAt) / 0.52);
        if (fade <= 0) {
          done();
          return;
        }
        if (elapsed <= approach + 0.15 || run.closing)
          move(run.closing ? fadeStart * fade : k);
        const opacity = approach
          ? smooth((elapsed - 0.49) / 0.36)
          : smooth(elapsed / 0.2);
        el.style.opacity = String(opacity * fade);
        if (elapsed >= approach - 0.4) stage?.draw(run.time);
        if (elapsed >= approach) audio.update(level.current);
        const texts = captions(run);
        [code.current, title.current, detail.current].forEach((node, i) => {
          if (node && node.textContent !== texts[i])
            node.textContent = texts[i];
        });
        if (reward.current) {
          const a = smooth((run.time - 3.15) / 0.39),
            b = smooth((run.time - 4.07) / 0.56);
          reward.current.style.opacity = String(a * (1 - b));
          reward.current.style.transform = `translate(${31 * b}%,${-39 * b}%) scale(${(0.35 + 0.65 * a) * (1 - 0.79 * b)})`;
        }
        frame = requestAnimationFrame(draw);
      } catch (error) {
        fail(error);
      }
    };
    if (view) view.cinematic = true;
    window.addEventListener("keydown", key, true);
    document.addEventListener("visibilitychange", hidden);
    const timeout = setTimeout(() => {
      if (!stage) done();
    }, 6500);
    void import("./stage")
      .then((module) => {
        if (stopped || run.closing) {
          if (!stopped) done();
          return;
        }
        stage = module.stage(surface, run);
        frame = requestAnimationFrame(draw);
      })
      .catch(fail);
    return () => {
      stopped = true;
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", key, true);
      document.removeEventListener("visibilitychange", hidden);
      if (view) {
        view.cinematic = false;
        if (original && view === Viewport.instance) view.focus(original, width);
      }
      audio.stop();
      stage?.dispose();
    };
  }, [run, done, skip]);
  const shot = run.shot;
  const position = shot.target ? `[ ${shot.target.x}, ${shot.target.y} ]` : "";
  return (
    <Frame
      ref={screen}
      style={{ opacity: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label={t("事件动画")}
    >
      <canvas ref={canvas} aria-hidden />
      <div className="veil" />
      {shot.kind === "score" && (
        <div className="reward" ref={reward} style={{ opacity: 0 }}>
          +{units(shot.points)}
        </div>
      )}
      <div className="tag">{shot.preview ? t("动画预览") : position}</div>
      <div className="copy" aria-live="polite">
        <small ref={code} />
        <h2 ref={title} />
        <div className="detail" ref={detail} />
      </div>
      <button type="button" onClick={skip} autoFocus>
        {t("跳过 ››")}
      </button>
    </Frame>
  );
}
