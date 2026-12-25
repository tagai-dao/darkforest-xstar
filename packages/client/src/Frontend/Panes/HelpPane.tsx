import { t } from "@frontend/i18n/locale";
import styled from "styled-components";

import { GameListPanel } from "../Components/GameListPanel";
import { gameShortcuts } from "../Utils/gameShortcuts";

const Shortcuts = styled.dl`
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  align-items: center;
  gap: 9px 14px;
  margin: 0;
  padding: 14px;

  dt,
  dd {
    margin: 0;
  }

  kbd {
    display: inline-grid;
    place-items: center;
    min-width: 26px;
    height: 26px;
    box-sizing: border-box;
    border: 1px solid #4d7596;
    border-bottom-width: 2px;
    border-radius: 6px;
    background: #15273d;
    color: #78f8df;
    font:
      600 13px ui-monospace,
      Menlo,
      monospace;
    text-transform: uppercase;
  }
`;

const Links = styled.nav`
  display: grid;
  border-top: 1px solid #28394e;

  a {
    display: flex;
    justify-content: space-between;
    padding: 11px 14px;
    color: #b7e7fc;
    text-decoration: none;
  }

  a + a {
    border-top: 1px solid rgb(126 166 206 / 14%);
  }

  a:hover {
    background: rgb(114 168 219 / 12%);
    color: #edfbff;
  }

  a:focus-visible {
    outline: 2px solid #8bdfff;
    outline-offset: -2px;
  }
`;

/** 按 h 打开的帮助：快捷键说明，加上文档和视频教程两个入口。 */
export function HelpPane({ onClose }: { onClose: () => void }) {
  return (
    <GameListPanel title={t("帮助")} width={380} onClose={onClose}>
      <Shortcuts aria-label={t("快捷键")}>
        {Object.values(gameShortcuts).map(({ key, label }) => (
          // display: contents 让每组按键和说明直接参与外层网格对齐。
          <div key={key} style={{ display: "contents" }}>
            <dt>
              <kbd>{key}</kbd>
            </dt>
            <dd>{t(label)}</dd>
          </div>
        ))}
      </Shortcuts>
      {/* 新标签页打开，不中断正在进行的游戏。 */}
      <Links aria-label={t("帮助")}>
        <a href="/docs/overview" target="_blank" rel="noopener noreferrer">
          {t("游戏文档")} <span aria-hidden="true">↗</span>
        </a>
        <a href="/docs/videos" target="_blank" rel="noopener noreferrer">
          {t("视频教程")} <span aria-hidden="true">↗</span>
        </a>
      </Links>
    </GameListPanel>
  );
}
