import UIEmitter, { UIEmitterEvent } from "../../Utils/UIEmitter";
import { WalletSettings } from "../../Components/BrowserWallet";
import { changeLanguage, language, t } from "@frontend/i18n/locale";
import { useEffect, useId, useRef, useState } from "react";
import styled from "styled-components";

import { ownedArtifactName } from "../../Components/ownedArtifacts";
import { mapPanel } from "../../Styles/mapPanel";
import { DFZIndex } from "../../Utils/constants";
import {
  type ArtifactIndex,
  type Kind,
  kinds,
  labels,
  previewShot,
  type Shot,
} from "./director";

const Dock = styled.div`
  position: fixed;
  right: max(16px, env(safe-area-inset-right));
  bottom: max(16px, env(safe-area-inset-bottom));
  z-index: ${DFZIndex.TooltipPopup + 1};
  display: grid;
  justify-items: end;
  gap: 10px;
  pointer-events: auto;
  color: #eef6ff;
  button,
  select,
  input {
    cursor: pointer;
    color: inherit;
    font: inherit;
  }
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    border: 0;
    padding: 0;
    min-height: 32px;
  }
  button:hover {
    color: #78f8df;
  }
  :focus-visible {
    outline: 2px solid #78f8df;
    outline-offset: 3px;
  }
  button.gear {
    width: 42px;
    height: 42px;
    border-radius: 50%;
    border: 1px solid #7d9dd783;
    background: #101731f2;
    box-shadow: 0 4px 14px #0006;
  }
  button.gear[aria-expanded="true"] {
    background: #1b3150;
    color: #78f8df;
    border-color: #78f8df;
  }
`;
const Panel = styled.section`
  ${mapPanel}
  width:min(318px,calc(100vw - 32px));
  &[data-wallet="open"] {
    width: min(384px, calc(100vw - 32px));
  }
  max-height: calc(100dvh - 100px);
  box-sizing: border-box;
  overflow-y: auto;
  padding: 12px 17px 16px;
  box-shadow: 0 12px 60px #0009;
  font-size: 14px;
  header,
  .row,
  label,
  .section {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  header,
  .section {
    justify-content: space-between;
    width: 100%;
    font-size: 15px;
    font-weight: 600;
  }
  header {
    font-size: 17px;
    padding-bottom: 5px;
  }
  footer {
    display: flex;
    align-items: center;
    gap: 12px;
    border-top: 1px solid #42517377;
    padding-top: 12px;
  }
  footer label {
    font-size: 13px;
    line-height: 1.35;
    color: #d5e3ff;
    cursor: pointer;
  }
  footer input {
    flex: none;
  }
  .language {
    margin-left: auto;
    display: flex;
    gap: 8px;
  }
  .language button {
    box-sizing: border-box;
    width: 38px;
    height: 38px;
    border-radius: 7px;
    border: 1px solid #52628b;
    background: #192140;
    font:
      600 13px system-ui,
      sans-serif;
    color: #afbed8;
  }
  .language button:hover {
    color: #edfffc;
    border-color: #92c3cf;
  }
  .language button[aria-pressed="true"] {
    border-color: #78f8df;
    color: #91ffe7;
    background: #15363f;
    box-shadow:
      inset 0 0 0 1px #78f8df44,
      0 0 10px #55eac316;
  }
  [role="alert"] {
    font-size: 12px;
    color: #ffb6ab;
    margin-top: 6px;
  }
  header button {
    font-size: 23px;
    min-width: 28px;
    color: #9aaecc;
  }
  .section {
    height: 42px;
    border-top: 1px solid #42517377;
  }
  .section small {
    margin-left: auto;
    color: #9baecb;
    font:
      12px ui-monospace,
      monospace;
  }
  .section svg {
    transition: transform 0.2s;
  }
  .section[aria-expanded="true"] svg {
    transform: rotate(180deg);
  }
  .row {
    min-height: 39px;
    font-size: 13px;
    color: #d5e3ff;
  }
  .row label {
    cursor: pointer;
    flex: 1;
  }
  .row button {
    width: 34px;
    color: #80b7de;
  }
  .row button:hover {
    color: #78f8df;
    background: #243651;
    border-radius: 8px;
  }
  input {
    accent-color: #75efd8;
    margin: 0;
  }
  input[type="checkbox"] {
    width: 16px;
    height: 16px;
  }
  input[type="range"] {
    width: 42%;
    height: 16px;
  }
  output {
    color: #8ce6df;
    font-variant-numeric: tabular-nums;
    width: 24px;
    text-align: right;
  }
  select {
    background: #17243f;
    color: #b6ccf0;
    border-radius: 5px;
    border: 1px solid #485776;
    padding: 4px 3px;
    font-size: 12px;
    max-width: 100px;
  }
  .all {
    border-bottom: 1px solid #42517366;
    margin-bottom: 4px;
  }
  .all button {
    width: auto;
    color: #88ebdc;
  }
  .rows {
    padding-bottom: 6px;
  }
`;

type AudioControl = {
  label: string;
  on: boolean;
  toggle: (enabled: boolean) => void;
  volume: number;
  change: (value: number) => void;
};
export function Settings({
  audio,
  historySetting,
  disabled,
  change,
  preview,
  busy,
}: {
  audio: AudioControl[];
  historySetting?: [boolean, (visible: boolean) => void];
  disabled: Kind[];
  change: (value: Kind[]) => void;
  preview: (shot: Shot) => void;
  busy: boolean;
}) {
  const [languageError, setLanguageError] = useState(false);
  const [open, setOpen] = useState(false);
  const [showWallet, setShowWallet] = useState(false);
  const [sound, setSound] = useState(true);
  const [animations, setAnimations] = useState(false);
  const [sample, setSample] = useState<ArtifactIndex>(5);
  const root = useRef<HTMLDivElement>(null);
  const gear = useRef<HTMLButtonElement>(null);
  const id = useId();
  const panel = useRef<HTMLElement>(null);
  const walletToggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const emitter = UIEmitter.getInstance();
    let frame: number | undefined;
    const show = () => {
      setOpen(true);
      setShowWallet(true);
      setSound(false);
      setAnimations(false);
      frame = requestAnimationFrame(() => {
        if (panel.current) panel.current.scrollTop = 0;
        walletToggle.current?.focus({ preventScroll: true });
      });
    };
    emitter.on(UIEmitterEvent.OpenWalletSettings, show);
    return () => {
      emitter.off(UIEmitterEvent.OpenWalletSettings, show);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, []);

  const close = () => {
    setOpen(false);
    gear.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape, true);
    };
  }, [open]);
  const caret = (
    <svg aria-hidden width="15" height="15" viewBox="0 0 16 16">
      <path
        d="M3 6l5 5 5-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
    </svg>
  );
  const all = disabled.length === 0;
  return (
    <Dock
      ref={root}
      hidden={busy}
      style={busy ? { display: "none" } : undefined}
    >
      {open && (
        <Panel
          ref={panel}
          data-wallet={showWallet ? "open" : "closed"}
          aria-label={t("游戏设置")}
          id={id}
        >
          <header>
            {t("游戏设置")}
            <button aria-label={t("关闭设置")} onClick={close}>
              ×
            </button>
          </header>
          <button
            className="section"
            ref={walletToggle}
            aria-expanded={showWallet}
            onClick={() => setShowWallet(!showWallet)}
          >
            {t("钱包与授权")}
            {caret}
          </button>
          {showWallet && <WalletSettings />}
          <button
            className="section"
            aria-expanded={sound}
            onClick={() => setSound(!sound)}
          >
            {t("音频")}
            {caret}
          </button>
          {sound && (
            <div className="rows">
              {audio.map((a) => (
                <div className="row" key={a.label}>
                  <label>
                    <input
                      type="checkbox"
                      checked={a.on}
                      onChange={(e) => a.toggle(e.target.checked)}
                    />
                    {a.label}
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    value={a.volume}
                    aria-label={a.label + t("音量")}
                    onChange={(e) => a.change(Number(e.target.value))}
                  />
                  <output>{a.volume}</output>
                </div>
              ))}
            </div>
          )}
          <button
            className="section"
            aria-expanded={animations}
            onClick={() => setAnimations(!animations)}
          >
            {t("动画")}
            <small>
              {kinds.length - disabled.length} / {kinds.length}
            </small>
            {caret}
          </button>
          {animations && (
            <>
              <div className="row all">
                <label>
                  <input
                    ref={(el) => {
                      if (el)
                        el.indeterminate =
                          !all && disabled.length !== kinds.length;
                    }}
                    type="checkbox"
                    checked={all}
                    onChange={(e) => change(e.target.checked ? [] : kinds)}
                  />
                  {t("全部播放")}
                </label>
                <button onClick={() => change(kinds)}>{t("全部关闭")}</button>
              </div>
              {kinds.map((kind) => (
                <div className="row" key={kind}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!disabled.includes(kind)}
                      onChange={(e) =>
                        change(
                          e.target.checked
                            ? disabled.filter((k) => k !== kind)
                            : [...disabled, kind],
                        )
                      }
                    />
                    {labels[kind]}
                  </label>
                  {kind === "forge" && (
                    <select
                      aria-label={t("预览神器")}
                      value={sample}
                      onChange={(e) =>
                        setSample(Number(e.target.value) as ArtifactIndex)
                      }
                    >
                      {[6, 5, 4, 1].map((i) => (
                        <option key={i} value={i}>
                          {ownedArtifactName(i, 0)}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    aria-label={t("预览") + labels[kind]}
                    title={t("预览动画")}
                    onClick={() => preview(previewShot(kind, sample))}
                  >
                    <svg aria-hidden width="17" height="17" viewBox="0 0 16 16">
                      <path
                        fill="currentColor"
                        d="M4 2.9Q4 1.5 5.3 2.2L14 7.4Q15 8 14 8.6L5.3 13.8Q4 14.5 4 13.1Z"
                      />
                    </svg>
                  </button>
                </div>
              ))}
            </>
          )}
          <footer>
            {historySetting && (
              <label>
                <input
                  type="checkbox"
                  checked={historySetting[0]}
                  onChange={(e) => historySetting[1](e.target.checked)}
                />
                {t("显示动作记录")}
              </label>
            )}
            <div role="group" aria-label={t("界面语言")} className="language">
              {(["zh-CN", "en"] as const).map((code) => (
                <button
                  type="button"
                  key={code}
                  lang={code}
                  title={code === "en" ? "English" : "简体中文"}
                  aria-pressed={language === code}
                  onClick={() => setLanguageError(!changeLanguage(code, true))}
                >
                  {code === "en" ? "EN" : "中文"}
                </button>
              ))}
            </div>
          </footer>
          {languageError && <div role="alert">{t("无法保存语言设置。")}</div>}
        </Panel>
      )}
      <button
        ref={gear}
        className="gear"
        aria-controls={open ? id : undefined}
        aria-expanded={open}
        aria-label={t("游戏设置")}
        title={t("游戏设置")}
        onClick={() => setOpen(!open)}
      >
        <svg
          aria-hidden
          width="23"
          height="23"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.65"
          strokeLinejoin="round"
        >
          <path d="M10 2h4l.63 2.53 2.17 1.25 2.5-.72 2 3.47-1.86 1.8v3.34l1.86 1.8-2 3.47-2.5-.72-2.17 1.25L14 22h-4l-.63-2.53-2.17-1.25-2.5.72-2-3.47 1.86-1.8v-3.34L2.7 8.53l2-3.47 2.5.72 2.17-1.25Z" />
          <circle cx="12" cy="12" r="3.35" />
        </svg>
      </button>
    </Dock>
  );
}
