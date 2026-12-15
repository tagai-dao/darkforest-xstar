import { LanguageSelect } from "@frontend/i18n/LanguageSelect";
import { t } from "@frontend/i18n/locale";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { DFPMark } from "../Components/DFPMark";
import styles from "./LobbyScene.module.css";
import { LobbyStarMap } from "./LobbyStarMap";

function Brand() {
  return (
    <a
      className={styles.brand}
      href="#home-top"
      aria-label={t("Dark Forest Punk 首页")}
    >
      <DFPMark />
    </a>
  );
}

function ForestTitle({ echo = false }: { echo?: boolean }) {
  return (
    <span className={styles.forest} aria-hidden={echo || undefined}>
      DARK F
      <span className={styles.eclipse}>
        O
        <svg aria-hidden="true" className={styles.corona} viewBox="0 0 150 100">
          <path
            d="M35 36C-68 51 97 78 144 54Q157 43 115 36"
            strokeWidth="0.65"
          />
          <path
            d="M34 37C-44 51 100 73 139 53Q150 44 116 37"
            strokeWidth="1.6"
          />
          <path
            className={styles.signal}
            pathLength="100"
            d="M34 37C-44 51 100 73 139 53Q150 44 116 37"
          />
        </svg>
      </span>
      REST
    </span>
  );
}

// Hand-lettered second line of the game title.
function Punk() {
  return (
    <svg
      viewBox="0 0 396 155"
      aria-hidden="true"
      className={styles.punk}
      fill="currentColor"
    >
      <path
        fillRule="evenodd"
        d="M15 38Q62 12 103 20C139 29 91 74 54 79L34 121 26 125 30 114 21 128 15 126 37 60 26 62 30 54 13 59 19 50 10 53Z M62 60Q88 50 94 38L72 43Z"
      />
      <path d="M116 27 142 20 119 65Q102 106 125 82Q144 62 164 18L187 13Q171 60 140 94Q112 124 92 105Q78 92 116 27M108 32 113 29 93 69Z" />
      <path d="M158 107 195 13 214 11 222 63 254 7 268 4 266 10 276 4 225 102 211 110 204 101 197 57 176 100 168 101 164 111ZM240 59 268 13 262 31Z" />
      <path d="M247 103 285 10 305 7 289 51 364 3 359 12 377 4 364 18 297 64 351 108 334 101 357 120 329 109 279 80 268 105 259 105 263 96 254 105ZM360 23 385 9 381 15Z" />
      <path d="M15 142Q120 106 312 117L300 121 342 129Q190 120 70 145L83 139 2 154 32 142ZM102 148Q203 120 301 133L233 134Z" />
      <path d="M4 88 16 75 12 92ZM70 100 79 89 74 106ZM365 88 371 90 380 105ZM350 70 359 72 361 79Z" />
    </svg>
  );
}

function Menu() {
  const [open, setOpen] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (!nav.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);

  return (
    <nav
      ref={nav}
      className={styles.menu}
      aria-label={t("首页导航")}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <button
        ref={toggle}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={open ? "M5 5L19 19M19 5L5 19" : "M2 8H22M2 15H16"} />
        </svg>
        {t("菜单")}
      </button>
      {open && (
        <div className={styles.links}>
          <a href="#getting-started" onClick={close}>
            {t("如何开始")}
          </a>
          <a href="#how-to-play" onClick={close}>
            {t("怎么玩")}
          </a>
          <a href="#game-data" onClick={close}>
            {t("游戏数据")}
          </a>
          <Link to="/docs/overview" onClick={close}>
            {t("游戏文档 ↗")}
          </Link>
          <div className={styles.language}>
            <span>{t("游戏设置")}</span>
            <LanguageSelect />
          </div>
        </div>
      )}
    </nav>
  );
}

function SoundControl() {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const soundLabel = playing ? t("音乐开") : t("音乐关");
  const toggle = async () => {
    const track = audio.current;
    if (!track) return;
    if (!track.paused) return track.pause();
    track.volume = 0.35;
    try {
      await track.play();
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };
  return (
    <>
      <audio
        ref={audio}
        src="/sounds/crossing.mp3"
        preload="none"
        loop
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <button
        type="button"
        className={styles.sound}
        onClick={toggle}
        aria-pressed={playing}
        aria-label={t("背景音乐")}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 10v4m5-8v12m5-16v20m5-15v10m5-8v6" />
        </svg>
        <span>{failed ? t("重试播放") : soundLabel}</span>
      </button>
    </>
  );
}

export function LobbyScene({ children }: { children: ReactNode }) {
  return (
    <section
      id="home-top"
      aria-label="Dark Forest Punk"
      className={styles.scene}
    >
      <LobbyStarMap />
      <header className={styles.bar}>
        <Menu />
        <Brand />
        <div className={styles.actions}>
          <a href="#game-data">{t("游戏数据")}</a>
          <Link to="/docs/overview">
            {t("游戏文档")}
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 19 19 5M6 5H19V18" />
            </svg>
          </Link>
        </div>
      </header>

      <div className={styles.main}>
        <p className={styles.genre}>
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <circle cx="16" cy="16" r="10" />
            <ellipse
              cx="16"
              cy="16"
              rx="17"
              ry="4"
              transform="rotate(-33 16 16)"
            />
          </svg>
          {t("链上星际策略游戏")}
        </p>
        <h1 aria-label="Dark Forest Punk">
          <span className={styles.receiver}>
            <ForestTitle />
            <ForestTitle echo />
          </span>
          <Punk />
        </h1>
        <p className={styles.lead}>
          {t("从一颗星球出发，探索未知星域。")}
          <br />
          {t("指挥舰队，占领星球，将资源运往时空裂隙。")}
        </p>
        {children}
      </div>

      <footer className={styles.foot}>
        <a href="#getting-started" className={styles.scroll}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m5 6 7 7 7-7m-14 6 7 7 7-7" />
          </svg>
          {t("向下探索")}
        </a>
        <SoundControl />
      </footer>
    </section>
  );
}
