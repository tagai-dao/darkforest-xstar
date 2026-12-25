import { areaExploration } from "@backend/Save/ExplorationArea";
import {
  readExploration,
  saveExploration,
} from "@backend/Save/ExplorationSettings";
import { localGame } from "@backend/BrowserWallet/tagai";
import UIEmitter, { UIEmitterEvent } from "../../Utils/UIEmitter";
import { WalletSettings } from "../../Components/BrowserWallet";
import { RoundControls } from "../RoundControls";
import { changeLanguage, language, reloadGame, t } from "@frontend/i18n/locale";
import { getNetworkConfig } from "@mud/getNetworkConfig";
import { checkRpc, type RpcProblem, savedRpc, saveRpc } from "@mud/rpcEndpoint";
import { useEffect, useId, useRef, useState } from "react";
import styled from "styled-components";
import { Setting } from "@df/types";
import { type Address, zeroAddress } from "viem";

import { ownedArtifactName } from "../../Components/ownedArtifacts";
import { mapPanel } from "../../Styles/mapPanel";
import { useUIManager } from "../../Utils/AppHooks";
import { DFZIndex } from "../../Utils/constants";
import { useGameShortcut } from "../../Utils/useGameShortcut";
import { useBooleanSetting, useNumberSetting } from "../../Utils/SettingsHooks";
import Viewport, { getDefaultScroll } from "../Viewport";
import {
  type ArtifactIndex,
  type Kind,
  kinds,
  isBombKind,
  isCannonKind,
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
  &[hidden] {
    display: none;
  }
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
  .map-settings {
    display: grid;
    gap: 9px;
    margin: 4px 0 14px;
  }
  .map-settings label {
    color: #d5e3ff;
    font-size: 13px;
    justify-content: space-between;
  }
  .map-settings select {
    width: 48%;
    max-width: none;
    font-size: 13px;
  }
  .map-settings button {
    background: #192540;
    border: 1px solid #485776;
    border-radius: 6px;
    font-size: 13px;
    flex: 1;
  }
  .map-settings button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .map-settings small {
    color: #9baecb;
    font-size: 12px;
    line-height: 1.45;
  }
  input.rpc {
    box-sizing: border-box;
    width: 100%;
    padding: 7px 9px;
    border: 1px solid #485776;
    border-radius: 6px;
    background: #101a31;
    font-size: 13px;
    cursor: text;
  }
  .map-actions {
    display: flex;
    gap: 8px;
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
  .row label,
  .row .name {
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

    min-width: 0;
    width: 36%;
    max-width: 100px;
  }
  select.effects {
    width: 46%;
    max-width: 132px;
    text-overflow: ellipsis;
  }
  .row label input {
    flex-shrink: 0;
  }
  .row button {
    flex-shrink: 0;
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

const effects: Kind[] = kinds.filter(
  (k) => k === "bloom" || k === "wormhole" || isCannonKind(k) || isBombKind(k),
);
const animationRows = kinds
  .filter((k) => !effects.includes(k) || k === effects[0])
  .map((k) =>
    k === effects[0]
      ? { key: "effects", label: t("神器效果"), members: effects }
      : { key: k, label: labels[k], members: [k] },
  );

type AudioControl = {
  label: string;
  on: boolean;
  toggle: (enabled: boolean) => void;
  volume: number;
  change: (value: number) => void;
};
function MapSettings({ close }: { close: () => void }) {
  const ui = useUIManager();
  const game = { chainId: 31337, world: ui.getContractAddress() };
  const player = ui.getAccount() ?? zeroAddress;
  const [settings, update] = useState(() => readExploration(game, player));
  function change(next: Partial<typeof settings>) {
    saveExploration(game, player, next);
    update({ ...settings, ...next });
    window.dispatchEvent(new Event("df-explore"));
  }
  function start(
    event:
      | UIEmitterEvent.ShareMap
      | UIEmitterEvent.ImportMap
      | UIEmitterEvent.SelectExplorationArea,
  ) {
    close();
    UIEmitter.getInstance().emit(event);
  }
  return (
    <div className="map-settings">
      {localGame && (
        <>
          <label>
            {t("探索线程")}
            <select
              value={settings.cores}
              onChange={(e) => change({ cores: Number(e.target.value) })}
            >
              {[1, 2, 4, 8].map((n) => (
                <option value={n} key={n}>
                  {t("{0} 核", String(n))}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("探索方式")}
            <select
              value={settings.pattern}
              onChange={(e) => change({ pattern: e.target.value })}
            >
              {[
                "螺旋探索",
                "稀疏探索",
                "向中心探索",
                "宇宙中心",
                areaExploration,
              ].map((name) => (
                <option value={name} key={name}>
                  {t(name)}
                </option>
              ))}
            </select>
          </label>
          {settings.pattern === areaExploration && (
            <button
              type="button"
              onClick={() => start(UIEmitterEvent.SelectExplorationArea)}
            >
              {t("在地图上选择区域")}
            </button>
          )}
          <button onClick={() => change({ paused: !settings.paused })}>
            {settings.paused ? t("继续探索") : t("暂停探索")}
          </button>
        </>
      )}
      <div className="map-actions">
        <button onClick={() => start(UIEmitterEvent.ShareMap)}>
          {t("分享地图")}
        </button>
        <button onClick={() => start(UIEmitterEvent.ImportMap)}>
          {t("导入地图")}
        </button>
      </div>
    </div>
  );
}

// 滑杆用 1～100 的整数，对应滚轮缩放系数 1.0001～1.01。
const SCROLL_SCALE = 10_000;

/** 默认派遣能量、滚轮缩放速度和默认快捷键开关。 */
function ControlSettings() {
  const ui = useUIManager();
  const [shortcutsDisabled, setShortcutsDisabled] = useBooleanSetting(
    ui,
    Setting.DisableDefaultShortcuts,
  );
  // 没有单独调过出发能量的星球，都按这个比例派出。
  const [defaultEnergy, setDefaultEnergy] = useNumberSetting(
    ui,
    Setting.PlanetDefaultEnergyLevelToSend,
  );
  const [scrollSpeed, setScrollSpeed] = useState(() =>
    Math.round(
      ((Viewport.instance?.mouseSensitivity ?? getDefaultScroll()) - 1) *
        SCROLL_SCALE,
    ),
  );
  return (
    <div className="rows">
      <label className="row">
        <span className="name">{t("默认派遣能量")}</span>
        <input
          type="range"
          min={1}
          max={100}
          value={defaultEnergy}
          onChange={(e) => setDefaultEnergy(Number(e.target.value))}
        />
        <output style={{ width: 38 }}>{defaultEnergy}%</output>
      </label>
      <label className="row">
        <span className="name">{t("滚动速度")}</span>
        <input
          type="range"
          min={1}
          max={100}
          value={scrollSpeed}
          onChange={(e) => {
            const speed = Number(e.target.value);
            setScrollSpeed(speed);
            // 立即生效，并由 Viewport 写入本地存储。
            Viewport.instance?.setMouseSensitivty(speed / SCROLL_SCALE);
          }}
        />
        <output style={{ width: 38 }}>{scrollSpeed}</output>
      </label>
      <div className="row">
        <label>
          <input
            type="checkbox"
            checked={shortcutsDisabled}
            onChange={(e) => setShortcutsDisabled(e.target.checked)}
          />
          {t("禁用默认快捷键")}
        </label>
      </div>
    </div>
  );
}

const rpcProblems: Record<RpcProblem, string> = {
  url: t("请输入以 http:// 或 https:// 开头的地址。"),
  unreachable: t("连接不上这个节点，请检查地址。"),
  chain: t("RPC 链与当前游戏网络不一致"),
  world: t("这个节点上找不到本局游戏。"),
  logs: t("这个节点不支持查询游戏日志，无法同步，请换一个。"),
};

/** 修改 RPC 节点。先试连，通过后才保存，再重新载入游戏让所有连接一起切换。 */
function RpcSettings() {
  const [network] = useState(getNetworkConfig);
  const [saved] = useState(() => savedRpc(network.chainId));
  const [url, setUrl] = useState(saved ?? "");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const next = url.trim();

  function apply(value: string | undefined) {
    try {
      saveRpc(network.chainId, value);
    } catch {
      setError(t("无法保存节点设置。"));
      return;
    }
    reloadGame();
  }
  async function submit() {
    setError("");
    setChecking(true);
    const problem = await checkRpc(
      next,
      network.chainId,
      network.worldAddress as Address,
    );
    setChecking(false);
    if (problem) setError(rpcProblems[problem]);
    else apply(next);
  }

  return (
    <form
      className="map-settings"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <input
        className="rpc"
        type="text"
        inputMode="url"
        autoComplete="off"
        spellCheck={false}
        aria-label={t("RPC 节点地址")}
        placeholder={network.provider.jsonRpcUrl}
        value={url}
        disabled={checking}
        onChange={(e) => {
          setUrl(e.target.value);
          setError("");
        }}
      />
      <small>
        {t("留空时使用默认节点。自定义节点失效时，会自动改用默认节点。")}
      </small>
      <div className="map-actions">
        <button type="submit" disabled={checking || !next || next === saved}>
          {checking ? t("正在检查…") : t("保存并重新载入")}
        </button>
        {saved && (
          <button
            type="button"
            disabled={checking}
            onClick={() => apply(undefined)}
          >
            {t("恢复默认")}
          </button>
        )}
      </div>
      {error && <div role="alert">{error}</div>}
    </form>
  );
}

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
  const [showMap, setShowMap] = useState(true);
  const [showWallet, setShowWallet] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [showRpc, setShowRpc] = useState(false);
  const [sound, setSound] = useState(true);
  const [animations, setAnimations] = useState(false);
  const [effect, setEffect] = useState<Kind>("bloom");
  const [sample, setSample] = useState<ArtifactIndex>(5);
  const root = useRef<HTMLDivElement>(null);
  const gear = useRef<HTMLButtonElement>(null);
  // 播放动画时设置入口是隐藏的，此时按键也不响应。
  useGameShortcut("settings", () => {
    if (!busy) setOpen(!open);
  });
  const id = useId();
  const panel = useRef<HTMLElement>(null);
  const walletToggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const emitter = UIEmitter.getInstance();
    let frame: number | undefined;
    const show = () => {
      setOpen(true);
      setShowWallet(true);
      setShowMap(false);
      setShowControls(false);
      setShowRpc(false);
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
      <Panel
        ref={panel}
        hidden={!open}
        data-wallet={open && showWallet ? "open" : "closed"}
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
        {localGame ? (
          <RoundControls visible={open && showWallet} />
        ) : (
          open && showWallet && <WalletSettings />
        )}
        <button
          className="section"
          aria-expanded={showMap}
          onClick={() => setShowMap(!showMap)}
        >
          {localGame ? t("地图探索") : t("地图")}
          {caret}
        </button>
        {open && showMap && <MapSettings close={close} />}
        <button
          className="section"
          aria-expanded={showControls}
          onClick={() => setShowControls(!showControls)}
        >
          {t("操作与快捷键")}
          {caret}
        </button>
        {open && showControls && <ControlSettings />}
        <button
          className="section"
          aria-expanded={showRpc}
          onClick={() => setShowRpc(!showRpc)}
        >
          {t("修改 RPC 节点")}
          {caret}
        </button>
        {open && showRpc && <RpcSettings />}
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
            {
              animationRows.filter((row) =>
                row.members.some((k) => !disabled.includes(k)),
              ).length
            }{" "}
            / {animationRows.length}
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
            {animationRows.map(({ key, label, members }) => {
              const kind = key === "effects" ? effect : members[0];
              const muted = members.filter((k) => disabled.includes(k)).length;
              return (
                <div className="row" key={key}>
                  <label>
                    <input
                      type="checkbox"
                      ref={(el) => {
                        if (el)
                          el.indeterminate =
                            muted > 0 && muted < members.length;
                      }}
                      checked={muted === 0}
                      onChange={(e) => {
                        const others = disabled.filter(
                          (k) => !members.includes(k),
                        );
                        change(
                          e.target.checked ? others : [...others, ...members],
                        );
                      }}
                    />
                    {label}
                  </label>
                  {key === "effects" && (
                    <select
                      className="effects"
                      aria-label={t("预览神器效果")}
                      value={effect}
                      onChange={(e) => setEffect(e.target.value as Kind)}
                    >
                      {effects.map((k) => (
                        <option key={k} value={k}>
                          {labels[k]}
                        </option>
                      ))}
                    </select>
                  )}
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
              );
            })}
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
