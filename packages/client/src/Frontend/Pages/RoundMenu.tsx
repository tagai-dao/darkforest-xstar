import { addressSlug } from "@backend/Save/GameSave";
import { t } from "@frontend/i18n/locale";
import { getNetworkConfig } from "@mud/getNetworkConfig";
import { useEffect, useRef, useState } from "react";

import { fetchHomeRounds, type HomeRound } from "./homeRounds";
import styles from "./LobbyScene.module.css";

function roundLabel(round: HomeRound) {
  return t("第 {0} 期 {1}", round.round, addressSlug(round.world));
}

/** 右上角往期入口。只有一期时不显示。 */
export function RoundMenu() {
  const chainId = getNetworkConfig().chainId;
  const selected = getNetworkConfig().worldAddress.toLowerCase();
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [rounds, setRounds] = useState<HomeRound[]>([]);

  useEffect(() => {
    let active = true;
    void fetchHomeRounds(chainId, selected).then((list) => {
      if (active) setRounds(list?.rounds ?? []);
    });
    return () => {
      active = false;
    };
  }, [chainId, selected]);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [open]);

  if (rounds.length < 2) return null;

  return (
    <div className={styles.rounds} ref={box}>
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((value) => !value)}
      >
        {t("往期游戏")}
      </button>
      {open && (
        <ul className={styles.roundList} role="listbox">
          {rounds.map((round) => {
            const current = round.current;
            const viewing = round.world.toLowerCase() === selected;
            return (
              <li key={round.world}>
                <a
                  href={round.gamePath}
                  role="option"
                  aria-current={viewing ? "page" : undefined}
                  aria-selected={current}
                  className={current ? styles.currentRound : undefined}
                >
                  <span>{roundLabel(round)}</span>
                  {current && <small>{t("当期")}</small>}
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
