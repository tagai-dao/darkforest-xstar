import {
  type BrowserAction,
  historyKey,
  mergeActions,
  watchActions,
} from "@backend/BrowserWallet/history";
import {
  cancelQueuedAction,
  type QueuedGameAction,
} from "@backend/BrowserWallet/orderQueue";
import { locationIdFromDecStr } from "@df/serde";
import { ArtifactType } from "@df/types";
import { language, t } from "@frontend/i18n/locale";
import { useComponentValue } from "@latticexyz/react";
import { encodeEntity } from "@latticexyz/store-sync/recs";
import { useMUD } from "@mud/MUDContext";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import styled from "styled-components";
import { formatUnits, getAddress } from "viem";

import type {
  ActionRecord,
  AiproPrice,
} from "../../Backend/Save/FileChunkSource";
import { mapPanel } from "../Styles/mapPanel";
import { useUIManager } from "../Utils/AppHooks";
import { materialNames } from "../Utils/materialColor";
import { useQueuedGameActions } from "../Utils/useBrowserMode";
import { ownedArtifactName, ownedArtifactRarity } from "./ownedArtifacts";

const COLLAPSED_ROWS = 3;

const List = styled.section<{ $open: boolean }>`
  pointer-events: auto;
  box-sizing: border-box;
  /* 收起保持原来的窄条；展开按最长一行撑开，再由底部剩余宽度封顶。 */
  width: ${({ $open }) => ($open ? "max-content" : "min(540px, 100%)")};
  /* 展开后至少保持收起宽度；窗口不够时允许收缩，把坐标留在屏幕里。 */
  min-width: ${({ $open }) => ($open ? "min(540px, 100%)" : "0")};
  max-width: 100%;
  overflow: hidden;
  ${mapPanel}
  font-size: 12px;
  line-height: 1.55;
`;

const Header = styled.header`
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 12px;
  border-bottom: 1px solid #28394e;
`;

const Title = styled.h2`
  margin: 0;
  color: #f0f6ff;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
`;

const Count = styled.span`
  color: #90a6be;
`;

const Toggle = styled.button<{ $open: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin-left: auto;
  padding: 2px 8px;
  color: #78f8df;
  background: #252e59;
  border: 1px solid #454e86;
  border-radius: 8px;
  font: inherit;
  cursor: pointer;

  &::after {
    content: "";
    width: 5px;
    height: 5px;
    border-right: 1px solid currentColor;
    border-bottom: 1px solid currentColor;
    transform: rotate(${({ $open }) => ($open ? 45 : 225)}deg);
  }

  &:hover {
    background: #343d78;
    color: #e9faff;
  }

  &:focus-visible {
    outline: 2px solid #83d9ff;
    outline-offset: 2px;
  }
`;

const Scroller = styled.div<{ $open: boolean }>`
  max-height: ${({ $open }) => ($open ? "min(46dvh, 520px)" : "none")};
  overflow-x: ${({ $open }) => ($open ? "auto" : "hidden")};
  overflow-y: ${({ $open }) => ($open ? "auto" : "hidden")};
  scrollbar-width: thin;
  scrollbar-color: #3a536e transparent;
  overscroll-behavior: contain;
`;

const Row = styled.div<{ $open: boolean }>`
  display: grid;
  grid-template-columns: ${({ $open }) =>
    $open ? "88px max-content" : "88px minmax(0, 1fr)"};
  align-items: baseline;
  gap: 8px;
  min-height: 34px;
  padding: 7px 12px;
  box-sizing: border-box;
  /* 展开后整行按内容拉宽，列表被窗口卡住时仍能横向滚到行尾。 */
  width: ${({ $open }) => ($open ? "max-content" : "auto")};
  min-width: 100%;

  & + & {
    border-top: 1px solid rgb(125 163 203 / 14%);
  }

  &:hover,
  &:focus-within {
    background: rgb(114 168 219 / 8%);
  }
`;

const DateLabel = styled.span`
  color: #94a9c1;
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const ActionText = styled.div<{ $open: boolean }>`
  white-space: nowrap;
  ${({ $open }) =>
    $open
      ? `
          min-width: max-content;
        `
      : `
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
        `}
`;

const actionTone = {
  navigation: "#9bdefa",
  resources: "#f2cf8d",
  development: "#c6b6ff",
  neutral: "#b3c7dd",
};

const Source = styled.span<{ $browser: boolean }>`
  display: inline-block;
  min-width: 3.6em;
  padding: 1px 5px;
  margin-right: 7px;
  border-radius: 4px;
  text-align: center;
  white-space: nowrap;
  font-size: 11px;
  font-weight: 650;
  color: ${({ $browser }) => ($browser ? "#81f4d9" : "#cbb5ff")};
  background: ${({ $browser }) =>
    $browser ? "rgb(71 217 178 / 14%)" : "rgb(170 135 255 / 16%)"};
`;

const ActionType = styled.span<{ $tone: keyof typeof actionTone }>`
  margin-right: 6px;
  color: ${({ $tone }) => actionTone[$tone]};
  font-weight: 650;
`;

const QueueState = styled.span`
  color: #f2cf8d;
  margin-right: 6px;
`;

const CancelQueued = styled.button`
  margin-right: 6px;
  padding: 0 6px;
  color: #ffd0d8;
  background: rgb(255 120 140 / 12%);
  border: 1px solid rgb(255 156 173 / 35%);
  border-radius: 4px;
  font: inherit;
  cursor: pointer;

  &:hover {
    background: rgb(255 120 140 / 22%);
  }
`;

const TxLink = styled.a`
  color: #81e5cd;
  margin-right: 6px;
  text-decoration: none;
  &[data-state="pending"] {
    color: #f2cf8d;
  }
  &[data-state="reverted"] {
    color: #ff9cad;
  }
  &:hover {
    text-decoration: underline;
  }
`;

const Strategy = styled.span`
  margin-right: 6px;
  color: #9fb2c9;
`;

const CoordButton = styled.button`
  display: inline;
  padding: 0 2px;
  background: rgb(97 184 231 / 11%);
  border: none;
  border-radius: 3px;
  color: #a6e4ff;
  font: inherit;
  white-space: nowrap;
  cursor: pointer;

  &:hover {
    background: rgb(97 184 231 / 25%);
  }

  &:focus-visible {
    outline: 1px solid #83d9ff;
    outline-offset: 1px;
  }
`;

const Empty = styled.p`
  margin: 0;
  padding: 9px 12px;
  color: #a0b3cb;
`;

const actionTypes = new Map<string, [string, keyof typeof actionTone]>([
  ["revoke", [t("撤销授权"), "neutral"]],
  ["spawn", [t("出生"), "navigation"]],
  ["move", [t("舰队出航"), "navigation"]],
  ["revert-move", [t("召回舰队"), "navigation"]],
  ["upgrade", [t("升级星球"), "development"]],
  ["add-junk", [t("登记额度"), "development"]],
  ["clear-junk", [t("清除占用"), "development"]],
  ["buy-junk", [t("扩充额度"), "resources"]],
  ["buy-silver", [t("购买银"), "resources"]],
  ["withdraw-gas", [t("提现 Gas"), "resources"]],
  ["withdraw-silver", [t("提取银"), "resources"]],
  ["withdraw-resources", [t("批量换分"), "resources"]],
  ["withdraw-material", [t("提取材料"), "resources"]],
  ["claim", [t("领取游戏奖励"), "resources"]],
  ["claim-community", [t("领取社区奖励"), "resources"]],
  ["prospect", [t("勘探"), "development"]],
  ["find-artifact", [t("寻找神器"), "development"]],
  ["charge-artifact", [t("充能神器"), "development"]],
  ["activate-artifact", [t("激活神器"), "development"]],
  ["shutdown-artifact", [t("关闭神器"), "development"]],
  ["land-bomb", [t("投放炸弹"), "development"]],
  ["switch-strategy", [t("切换策略"), "neutral"]],
]);

export type ActionTextPart =
  | { kind: "text"; value: string }
  | { kind: "coord"; x: number; y: number; label: string };

/** 把一行动作说明拆成普通文字和可点击的坐标。坐标形如 (79942, 62)。 */
export function actionTextParts(text: string): ActionTextPart[] {
  const coordinate = /\((-?\d+),\s*(-?\d+)\)/g;
  const parts: ActionTextPart[] = [];
  let last = 0;
  for (
    let match = coordinate.exec(text);
    match;
    match = coordinate.exec(text)
  ) {
    const index = match.index;
    if (index > last) {
      parts.push({ kind: "text", value: text.slice(last, index) });
    }
    parts.push({
      kind: "coord",
      x: Number(match[1]),
      y: Number(match[2]),
      label: match[0],
    });
    last = index + match[0].length;
  }
  if (last < text.length) {
    parts.push({ kind: "text", value: text.slice(last) });
  }
  return parts;
}

/** 记录里的 time 是 ISO 字符串。页面上显示成本地的月日和时间。 */
export function formatActionTime(time: string | undefined): string {
  if (!time) {
    return t("时间未知");
  }
  const date = new Date(time);
  if (Number.isNaN(date.getTime())) {
    return time;
  }
  return date.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function FoundArtifactMetadata({ id }: { id: number }) {
  const {
    components: { Artifact },
  } = useMUD();
  const artifact = useComponentValue(
    Artifact,
    encodeEntity(Artifact.metadata.keySchema, { id }),
  );
  if (!artifact) return null;
  const name = ownedArtifactName(artifact.artifactIndex, ArtifactType.Unknown);
  const rarity = ownedArtifactRarity(artifact.rarity);
  return (
    <span>
      {" "}
      · {rarity} {name}
    </span>
  );
}

/** 收起时只渲染最新三条。展开后保留完整记录。 */
export function ActionHistory({
  actions: agent,
  visible = true,
}: {
  actions: ActionRecord[];
  visible?: boolean;
}) {
  const uiManager = useUIManager();
  const player = uiManager.getAccount();
  const world = uiManager.getContractAddress();
  const scope = useMemo(
    () =>
      player
        ? { player: getAddress(player), world: getAddress(world) }
        : undefined,
    [player, world],
  );
  const key = scope ? historyKey(scope) : undefined;
  const [local, setLocal] = useState<{ key: string; rows: BrowserAction[] }>();
  useEffect(() => {
    if (!key || !scope) return;
    return watchActions(scope, (rows) => setLocal({ key, rows }));
  }, [key, scope]);
  const queued = useQueuedGameActions();
  const history = useMemo(
    () => mergeActions(agent, local && local.key === key ? local.rows : []),
    [agent, key, local],
  );
  const actions = useMemo(
    () => [
      ...history,
      ...queued.map((row) => ({ ...row, source: "browser" as const })),
    ],
    [history, queued],
  );
  const location = (hash?: string) => {
    if (!hash) return "";
    try {
      const id = locationIdFromDecStr(hash);
      const coords = uiManager.getLocationOfPlanet(id)?.coords;
      return coords ? `(${coords.x}, ${coords.y})` : `#${id.slice(-8)}`;
    } catch {
      return "";
    }
  };
  const describe = (row: BrowserAction | QueuedGameAction) => {
    const route = [location(row.from), location(row.to)]
      .filter(Boolean)
      .join(" → ");
    const unit =
      row.material === undefined
        ? t("能量")
        : row.material === 0
          ? t("银")
          : materialNames[row.material];
    const amount =
      row.amount && /^\d+$/.test(row.amount)
        ? formatUnits(BigInt(row.amount), 3) +
          " " +
          (row.action === "withdraw-resources" ? t("分") : unit)
        : "";
    return [
      route,
      row.branch && t(row.branch),
      row.item && "#" + row.item,
      amount,
    ]
      .filter(Boolean)
      .join(" · ");
  };
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const listId = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const startIndex = open ? 0 : Math.max(0, actions.length - COLLAPSED_ROWS);
  const visibleActions = open ? actions : actions.slice(startIndex);

  const focusCoordinate = (x: number, y: number) => {
    try {
      // 已知坐标会选中星球，以当前缩放定位。
      uiManager.centerCoords({ x, y });
    } catch {
      // 画面还没建好。
    }
  };

  useLayoutEffect(() => {
    const box = scroller.current;
    if (open && box && followLatest.current) {
      box.scrollTop = box.scrollHeight;
    }
  }, [actions, open, visible]);

  if (!visible) return null;

  return (
    <List $open={open} aria-labelledby={titleId}>
      <Header>
        <Title id={titleId}>{t("动作记录")}</Title>
        <Count>
          {actions.length}{" "}
          {language === "en" && actions.length === 1 ? "entry" : t("条")}
        </Count>
        {actions.length > COLLAPSED_ROWS && (
          <Toggle
            type="button"
            $open={open}
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => {
              followLatest.current = true;
              setOpen((current) => !current);
            }}
          >
            {open ? t("收起") : t("展开")}
          </Toggle>
        )}
      </Header>
      {actions.length === 0 ? (
        <Empty>{t("暂无动作记录")}</Empty>
      ) : (
        <Scroller
          id={listId}
          ref={scroller}
          $open={open}
          onScroll={({ currentTarget }) => {
            if (open) {
              const { scrollHeight, scrollTop, clientHeight } = currentTarget;
              followLatest.current =
                scrollHeight - scrollTop - clientHeight < 8;
            }
          }}
        >
          {visibleActions.map((action, index) => {
            const [label, tone] =
              actionTypes.get(action.action) ??
              ([action.action, "neutral"] as const);
            const queuedRow =
              "status" in action &&
              (action.status === "queued" || action.status === "preparing")
                ? (action as QueuedGameAction)
                : undefined;
            const browser =
              "status" in action && !queuedRow
                ? (action as BrowserAction)
                : undefined;
            const source = action.source ?? (browser ? undefined : "agent");
            const sourceLabel =
              source === "browser"
                ? t("浏览器")
                : source === "tagai" ||
                    (!source && browser?.legacySigner === "tagai")
                  ? "TagAI"
                  : source === "agent"
                    ? "Agent"
                    : browser?.legacySigner === "proxy"
                      ? t("代理签名")
                      : undefined;
            let detail = action.detail ?? "";
            if (queuedRow) detail = describe(queuedRow);
            else if (browser) detail = describe(browser);
            // 新日志已包含名称和稀有度，只给以神器编号结尾的旧记录补显示。
            const foundArtifactId =
              action.action === "find-artifact"
                ? Number(
                    /(?:^|,\s*)artifact #(\d{1,10})\s*$/i.exec(detail)?.[1],
                  )
                : 0;
            return (
              <Row key={startIndex + index} $open={open}>
                <DateLabel title={action.time}>
                  {formatActionTime(action.time)}
                </DateLabel>
                <ActionText
                  $open={open}
                  title={open ? undefined : action.detail}
                >
                  {sourceLabel && (
                    <Source $browser={source === "browser"}>
                      {sourceLabel}
                    </Source>
                  )}
                  <ActionType $tone={tone} title={action.action}>
                    {label}
                  </ActionType>
                  {queuedRow && (
                    <>
                      <QueueState>
                        {queuedRow.status === "preparing"
                          ? t("准备中")
                          : t("排队中")}
                      </QueueState>
                      <CancelQueued
                        type="button"
                        onClick={() => cancelQueuedAction(queuedRow.id)}
                      >
                        {t("取消")}
                      </CancelQueued>
                    </>
                  )}
                  {browser && (
                    <TxLink
                      href={`https://bscscan.com/tx/${browser.tx}`}
                      title={browser.tx}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-state={browser.status}
                    >
                      {browser.status === "success"
                        ? t("已确认")
                        : browser.status === "pending"
                          ? t("等待确认")
                          : t("交易失败")}
                    </TxLink>
                  )}
                  {action.strategy && <Strategy>{action.strategy}</Strategy>}
                  {actionTextParts(detail).map((part, partIndex) =>
                    part.kind === "text" ? (
                      <span key={partIndex}>{part.value}</span>
                    ) : (
                      <CoordButton
                        key={partIndex}
                        type="button"
                        onClick={() => focusCoordinate(part.x, part.y)}
                      >
                        {part.label}
                      </CoordButton>
                    ),
                  )}
                  {foundArtifactId > 0 && foundArtifactId <= 0xffffffff && (
                    <FoundArtifactMetadata id={foundArtifactId} />
                  )}
                </ActionText>
              </Row>
            );
          })}
        </Scroller>
      )}
    </List>
  );
}

export function aiproPriceLabel(text: string | undefined): string {
  if (!text) {
    return t("价格未接入");
  }
  try {
    const price = JSON.parse(text) as AiproPrice;
    if (typeof price.price === "number" && Number.isFinite(price.price)) {
      return String(price.price);
    }
  } catch {
    // 半截文件不当成价格。
  }
  return t("价格未接入");
}
