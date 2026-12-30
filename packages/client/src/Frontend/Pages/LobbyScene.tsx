import {
  identity,
  login,
  logout,
  refreshTagAIProfile,
} from "@backend/BrowserWallet/tagai";
import { tagaiMenuName } from "@backend/BrowserWallet/tagaiPlayerName";
import { LanguageSelect } from "@frontend/i18n/LanguageSelect";
import { t } from "@frontend/i18n/locale";
import { copyWithNotice } from "@frontend/Utils/copyNotice";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { DFPMark } from "../Components/DFPMark";
import styles from "./LobbyScene.module.css";
import { LobbyStarMap } from "./LobbyStarMap";
import { RoundMenu } from "./RoundMenu";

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

function GuestAvatar() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5.5 19c1.2-3.2 3.5-4.8 6.5-4.8s5.3 1.6 6.5 4.8" />
    </svg>
  );
}

function AccountMenu() {
  const [user, setUser] = useState(identity);
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [portrait, setPortrait] = useState(true);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!user?.address) return;
    let live = true;
    // 已登录会话补一次资料，这样不用重新登录也能显示头像。
    void refreshTagAIProfile(user.address)
      .then(() => {
        if (live) setUser(identity());
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [user?.address]);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const username = user ? tagaiMenuName(user) : undefined;
  return (
    <div className={styles.account} ref={box}>
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={username ?? t("账户菜单")}
        onClick={() => {
          setOpen((value) => !value);
          setCopied(false);
        }}
      >
        {user?.avatar && portrait ? (
          <img src={user.avatar} alt="" onError={() => setPortrait(false)} />
        ) : (
          <span aria-hidden="true">
            {username ? username.slice(0, 1).toUpperCase() : <GuestAvatar />}
          </span>
        )}
        {username && <b>{username}</b>}
      </button>
      {open && (
        <div className={styles.accountMenu} role="menu">
          {user ? (
            <div className={styles.accountAddress}>
              {/* 菜单里只显示缩写，完整地址交给复制按钮。 */}
              <code title={user.address}>
                {user.address.slice(0, 6)}…{user.address.slice(-4)}
              </code>
              <button
                type="button"
                aria-label={t("点击复制地址")}
                onClick={() => {
                  void copyWithNotice(user.address, t("地址已复制")).then(() =>
                    setCopied(true),
                  );
                }}
              >
                {copied ? (
                  t("已复制")
                ) : (
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="8" y="8" width="11" height="11" rx="2" />
                    <path d="M6 16H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                )}
              </button>
            </div>
          ) : (
            <button
              className={styles.accountLogin}
              type="button"
              role="menuitem"
              onClick={() => void login().catch(() => {})}
            >
              {t("登录")}
            </button>
          )}
          <div className={styles.accountOptions}>
            <Link
              to="/docs/overview"
              role="menuitem"
              onClick={() => setOpen(false)}
            >
              {t("游戏文档")}
            </Link>
            <LanguageSelect />
          </div>
          {user && (
            <button type="button" role="menuitem" onClick={logout}>
              {t("退出登录")}
            </button>
          )}
        </div>
      )}
    </div>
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
        <Brand />
        <div className={styles.actions}>
          <RoundMenu />
          <Link to="/market" className={styles.market}>
            {t("神器市场")}
          </Link>
          <AccountMenu />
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
