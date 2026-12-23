import { type Offer, readMarket } from "@backend/GameLogic/artifactMarket";
import { t } from "@frontend/i18n/locale";
import { useMUD } from "@mud/MUDContext";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import styled, { keyframes } from "styled-components";
import { formatEther, getAddress, zeroAddress } from "viem";

import {
  artifactCardStyle,
  cardGap,
  cardWidth,
} from "../Components/artifactCardStyle";
import {
  ownedArtifactName,
  ownedArtifactRarity,
} from "../Components/ownedArtifacts";
import { artifactNftImage } from "../Utils/artifactNftImage";

const slide = keyframes`
 from {transform:translateX(0)}
 to {transform:translateX(calc(-1 * min(100%, ${cardWidth}px) - ${cardGap}px))}
`;
const Panel = styled.section`
  margin-bottom: 16px;
  padding: 14px 16px 16px;
  background: var(--lobby-panel);
  border: 1px solid var(--lobby-line);
  border-radius: 16px;
  header,
  .controls {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  header {
    justify-content: space-between;
    margin-bottom: 12px;
  }
  h3 {
    margin: 0;
    font: 400 21px/1.4 var(--display-font);
  }
  a {
    color: var(--lobby-accent);
    text-decoration: none;
    font-size: 14px;
  }
  .more,
  .empty,
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    border-radius: 9px;
    border: 1px solid #366566;
    background: #102c38;
    padding: 5px 12px;
    cursor: pointer;
  }
  .empty {
    display: flex;
    margin: auto;
    padding: 10px 20px;
    min-height: 48px;
    width: fit-content;
  }
  .controls {
    justify-content: center;
  }
  button {
    flex: none;
    padding: 0;
    width: 32px;
    height: 32px;
    color: var(--lobby-accent);
    font-size: 20px;
  }
  a:hover,
  button:hover {
    background: #1a414d;
    border-color: var(--lobby-accent);
  }
  .pause {
    font-size: 13px;
    font-family: monospace;
  }
  .viewport {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    touch-action: pan-y;
  }
  .window {
    overflow: hidden;
    max-width: 100%;
  }
  .track {
    display: flex;
    gap: ${cardGap}px;
  }
  .track[data-step] {
    animation: ${slide} 0.38s ease-in-out both;
  }
  .track[data-step="-1"] {
    animation-direction: reverse;
  }
  .slot {
    flex: 0 0 min(100%, ${cardWidth}px);
    min-width: 0;
  }
  .item {
    ${artifactCardStyle}
    height: 100%;
  }
  .item:hover {
    border-color: var(--lobby-accent);
  }
  .item:focus-visible {
    outline-offset: -3px;
  }
  .detail {
    display: grid;
    gap: 3px;
    min-width: 0;
  }
  .detail strong {
    font-size: 15px;
  }
  .state {
    text-align: center;
    color: var(--lobby-muted);
    padding: 10px;
  }
  @media (max-width: 540px) {
    padding: 12px 9px;
    .controls,
    header {
      gap: 4px;
    }
    .more {
      padding: 5px 8px;
    }
    button {
      width: 27px;
    }
  }
`;

function Carousel({ rows }: { rows: Offer[] }) {
  const box = useRef<HTMLDivElement>(null);
  const touch = useRef<number>();
  const [capacity, setCapacity] = useState(1);
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [hover, setHover] = useState(false);
  const [focused, setFocused] = useState(false);
  const loop = rows.length > 1;
  const visible = Math.min(rows.length, capacity);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setCapacity(
        Math.max(
          1,
          Math.floor(
            (entry.contentRect.width + cardGap) / (cardWidth + cardGap),
          ),
        ),
      ),
    );
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!loop || step || paused || hover || focused) return;
    const timer = setTimeout(() => setStep(1), 3500);
    return () => clearTimeout(timer);
  }, [loop, step, paused, hover, focused]);
  function move(direction: number) {
    if (step || !loop) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setIndex((i) => (i + direction + rows.length) % rows.length);
    } else setStep(direction);
  }
  return (
    <>
      <header>
        <h3>{t("在售神器")}</h3>
        <div className="controls">
          {loop && (
            <button
              type="button"
              className="pause"
              onClick={() => setPaused(!paused)}
              aria-label={paused ? t("继续轮播") : t("暂停轮播")}
            >
              {paused ? "▶" : "Ⅱ"}
            </button>
          )}
          <More />
        </div>
      </header>
      <div className="controls">
        {loop && (
          <button
            type="button"
            aria-label={t("上一件神器")}
            onClick={() => move(-1)}
          >
            ‹
          </button>
        )}
        <div
          ref={box}
          className="viewport"
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => setHover(false)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onTouchStart={(e) => {
            touch.current = e.touches[0].clientX;
          }}
          onTouchEnd={(e) => {
            const dx = e.changedTouches[0].clientX - (touch.current ?? 0);
            if (Math.abs(dx) > 35) move(dx < 0 ? 1 : -1);
          }}
        >
          <div
            className="window"
            style={{ width: visible * (cardWidth + cardGap) - cardGap }}
          >
            <div
              className="track"
              data-step={step || undefined}
              onAnimationEnd={(e) => {
                if (e.target === e.currentTarget) {
                  setIndex((index + step + rows.length) % rows.length);
                  setStep(0);
                }
              }}
            >
              {Array.from({ length: visible + (step ? 1 : 0) }, (_, i) => {
                const row =
                  rows[
                    (index + i + (step < 0 ? -1 : 0) + rows.length) %
                      rows.length
                  ];
                const name = ownedArtifactName(row.index, 0);
                const price = formatEther(row.price!) + " AIPRO";
                const extra = step < 0 ? i === 0 : i === visible;
                return (
                  <div
                    className="slot"
                    key={String(row.id) + (extra ? "-extra" : "")}
                    aria-hidden={extra || undefined}
                  >
                    <Link
                      to="/market"
                      className="item"
                      tabIndex={extra ? -1 : 0}
                    >
                      <img
                        src={artifactNftImage(row.index, row.rarity)}
                        alt=""
                      />
                      <span className="detail">
                        <small>
                          {ownedArtifactRarity(row.rarity)} · #{String(row.id)}
                        </small>
                        <strong>{name}</strong>
                        <b title={price}>{price}</b>
                      </span>
                    </Link>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        {loop && (
          <button
            type="button"
            aria-label={t("下一件神器")}
            onClick={() => move(1)}
          >
            ›
          </button>
        )}
      </div>
    </>
  );
}
function More() {
  return (
    <Link className="more" to="/market">
      {t("更多神器")} <span aria-hidden="true">↗</span>
    </Link>
  );
}

export function HomeArtifactMarket() {
  const {
    network: { publicClient, worldAddress },
  } = useMUD();
  const [rows, setRows] = useState<Offer[] | null>();
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const data = await readMarket(
          publicClient,
          getAddress(worldAddress),
          zeroAddress,
          false,
          0,
          10,
        );
        if (!stopped) setRows(data.rows);
      } catch {
        if (!stopped) setRows(null);
      } finally {
        if (!stopped) timer = setTimeout(refresh, 30000);
      }
    }
    void refresh();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [publicClient, worldAddress]);
  return (
    <Panel aria-label={t("在售神器")}>
      {rows?.length ? (
        <Carousel
          key={rows.map((r) => String(r.nonce)).join("-")}
          rows={rows}
        />
      ) : (
        <>
          <header>
            <h3>{t("在售神器")}</h3>
            <More />
          </header>
          {rows ? (
            <Link className="empty" to="/market">
              {t("还没有挂单的神器")} <span aria-hidden="true">→</span>
            </Link>
          ) : (
            <div className="state">
              {rows === null ? t("暂时无法读取在售神器") : t("读取中")}
            </div>
          )}
        </>
      )}
    </Panel>
  );
}
