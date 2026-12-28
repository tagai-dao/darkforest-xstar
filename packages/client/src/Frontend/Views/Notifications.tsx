import { Setting } from "@df/types";
import { t } from "@frontend/i18n/locale";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import styled from "styled-components";

import type { NotificationInfo } from "../Game/NotificationManager";
import NotificationManager, {
  NotificationManagerEvent,
  NotificationType,
} from "../Game/NotificationManager";
import { mapPanel, PanelBody } from "../Styles/mapPanel";
import { useUIManager } from "../Utils/AppHooks";
import { useGameShortcut } from "../Utils/useGameShortcut";

/** 本局通知历史。unread 只影响角标和行样式，清除未读不会删掉这条事件。 */
type HistoryNotification = NotificationInfo & {
  unread: boolean;
};

/**
 * 每种通知对应一条 24x24 线框路径。
 * 发现类、战斗类、交易类分开画，列表里一眼能看出事件种类。
 */
const NOTIFICATION_GLYPH: Record<NotificationType, string> = {
  [NotificationType.Tx]: "M7 3h7l5 5v13H7zM14 3v5h5M9 13h6M9 17h4",
  [NotificationType.CanUpgrade]: "m5 12 7-7 7 7M5 19l7-7 7 7",
  [NotificationType.BalanceEmpty]: "M4 8h16v10H4zM4 11h16M8 15h4",
  [NotificationType.WelcomePlayer]: "M4 11 12 4l8 7v9H4z",
  [NotificationType.FoundSpace]: "M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16",
  [NotificationType.FoundDeepSpace]:
    "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8",
  [NotificationType.FoundDeadSpace]:
    "M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16M9 9l6 6m0-6-6 6",
  [NotificationType.FoundPirates]:
    "M5 12a7 7 0 0 1 14 0v2H5zM9 16h.1M15 16h.1M8 20h8",
  [NotificationType.FoundSilver]: "M12 3 4 9l8 12 8-12z",
  [NotificationType.FoundSilverBank]:
    "M12 3v3M12 18v3M3 12h3M18 12h3M6.2 6.2l2.1 2.1M15.7 15.7l2.1 2.1M17.8 6.2l-2.1 2.1M8.3 15.7l-2.1 2.1M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8",
  [NotificationType.FoundTradingPost]:
    "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M8 12h8M12 8v8",
  [NotificationType.FoundComet]: "M15 9a4 4 0 1 0 .1 0M4 20l8-8",
  [NotificationType.FoundFoundry]: "M4 20V10l4-3 4 3 4-3 4 3v10z",
  [NotificationType.FoundBiome]:
    "M12 20c6-4 8-8 8-12a8 8 0 0 0-16 0c0 4 2 8 8 12z",
  [NotificationType.FoundBiomeOcean]:
    "M3 14c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 18c2-2 4-2 6 0s4 2 6 0 4-2 6 0",
  [NotificationType.FoundBiomeForest]: "M12 3 6 13h4l-3 8h10l-3-8h4z",
  [NotificationType.FoundBiomeGrassland]:
    "M5 20c2-6 2-10 0-14M12 20c1-7 1-11 0-16M19 20c-2-6-2-10 0-14",
  [NotificationType.FoundBiomeTundra]: "M12 3v18M5 7l14 10M19 7 5 17",
  [NotificationType.FoundBiomeSwamp]:
    "M4 18c3-2 5-6 4-12M12 18c2-3 3-7 2-13M20 18c-3-2-4-6-3-11",
  [NotificationType.FoundBiomeDesert]:
    "M4 18c4-6 6-6 8 0 2-4 4-4 8 0M16 7a2 2 0 1 0 .1 0",
  [NotificationType.FoundBiomeIce]:
    "M12 3v18M5 8l14 8M19 8 5 16M8 4l8 16M16 4 8 20",
  [NotificationType.FoundBiomeWasteland]: "M4 18h16M7 18 10 8l3 6 2-4 3 8",
  [NotificationType.FoundBiomeLava]:
    "M12 3c2 4 6 6 6 11a6 6 0 1 1-12 0c0-5 4-7 6-11z",
  [NotificationType.FoundBiomeCorrupted]:
    "M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16M9 10h.1M15 10h.1M8 15c1.5 1 6.5 1 8 0",
  [NotificationType.PlanetLost]:
    "M12 3 4 6v5q0 6 8 10 8-4 8-10V6zM9 9l6 6m0-6-6 6",
  [NotificationType.PlanetWon]: "M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0",
  [NotificationType.PlanetAttacked]:
    "M12 3 4 6v5q0 6 8 10 8-4 8-10V6zM12 8v4m0 3v.1",
  [NotificationType.PlanetSupportedByGuild]:
    "M12 3 4 6v5q0 6 8 10 8-4 8-10V6zM12 8v7m-3.5-3.5h7",
  [NotificationType.ArtifactProspected]:
    "M11 5a6 6 0 1 0 0 12 6 6 0 1 0 0-12M20 20l-4-4",
  [NotificationType.ArtifactFound]: "M12 3 4 9l8 12 8-12zM12 3v18",
  [NotificationType.ReceivedPlanet]:
    "M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16M12 8v8M8 12h8",
  [NotificationType.Generic]:
    "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 11v5m0-9v.1",
  [NotificationType.TxInitError]: "M12 3 2 21h20L12 3zM12 9v5m0 3v.1",
  [NotificationType.GuildInvitation]: "M3 5h18v14H3zM3 6l9 7 9-7",
};

function isAlertType(type: NotificationType) {
  return (
    type === NotificationType.PlanetAttacked ||
    type === NotificationType.PlanetLost ||
    type === NotificationType.TxInitError ||
    type === NotificationType.BalanceEmpty
  );
}

function NotificationIcon({
  notification,
}: {
  notification: NotificationInfo;
}) {
  const path =
    NOTIFICATION_GLYPH[notification.type] ??
    NOTIFICATION_GLYPH[NotificationType.Generic];
  return (
    <Icon aria-hidden="true" $alert={isAlertType(notification.type)}>
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={path} />
      </svg>
    </Icon>
  );
}

export function NotificationsPane() {
  const [items, setItems] = useState<HistoryNotification[]>([]);
  const [invite, setInvite] = useState<NotificationInfo>();

  const uiManager = useUIManager();

  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const listId = useId();
  // 悬停也会展开，所以打开列表本身不算已读。
  const listOpen = pinned || hovered;
  const unreadCount = items.filter((item) => item.unread).length;
  const close = () => {
    setPinned(false);
    setHovered(false);
  };

  // 鼠标悬停也会展开列表，所以按“当前是否看得见”来切换。
  useGameShortcut("notifications", () =>
    listOpen ? close() : setPinned(true),
  );

  const markRead = useCallback((id?: string) => {
    setInvite((current) => (!id || current?.id === id ? undefined : current));
    setItems((arr) =>
      arr.map((item) =>
        id === undefined || item.id === id ? { ...item, unread: false } : item,
      ),
    );
  }, []);

  const runAction = (item: NotificationInfo) => {
    markRead(item.id);
    close();
    item.action?.onClick();
  };

  useEffect(() => {
    if (!invite) return;
    const timeout = window.setTimeout(() => setInvite(undefined), 5000);
    return () => window.clearTimeout(timeout);
  }, [invite]);

  useEffect(() => {
    if (!listOpen) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      close();
      toggle.current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [listOpen]);

  // listen for new notifs
  useEffect(() => {
    const notifManager = NotificationManager.getInstance();

    const addNotif = (notif: NotificationInfo) => {
      const notifMove = uiManager.getBooleanSetting(Setting.MoveNotifications);

      if (
        !notifMove &&
        notif.type === NotificationType.Tx &&
        notif.txData?.methodName === "move"
      ) {
        return;
      }

      setItems((arr) => [
        { ...notif, unread: true },
        ...arr.filter((item) => item.id !== notif.id),
      ]);
      if (notif.type === NotificationType.GuildInvitation) setInvite(notif);
    };

    // 外部要求清掉某条时，只取消未读，历史还留着。
    const clearNotif = (id: string) => {
      markRead(id);
    };

    notifManager.on(NotificationManagerEvent.ClearNotification, clearNotif);
    notifManager.on(NotificationManagerEvent.Notify, addNotif);

    return () => {
      notifManager.removeListener(
        NotificationManagerEvent.ClearNotification,
        clearNotif,
      );
      notifManager.removeListener(NotificationManagerEvent.Notify, addNotif);
    };
  }, [markRead, uiManager]);

  return (
    <Dock ref={root} onMouseLeave={() => setHovered(false)}>
      <Trigger
        ref={toggle}
        type="button"
        aria-label={unreadCount ? `${t("通知")} ${unreadCount}` : t("通知")}
        aria-expanded={listOpen}
        aria-controls={listOpen ? listId : undefined}
        onMouseEnter={() => setHovered(true)}
        onClick={() => (pinned ? close() : setPinned(true))}
      >
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 10a6 6 0 0 1 12 0c0 5 2 5 2 7H4c0-2 2-2 2-7ZM10 20q2 2 4 0M12 2v2" />
        </svg>
        {unreadCount > 0 && (
          <strong aria-live="polite">
            {unreadCount > 99 ? "99+" : unreadCount}
          </strong>
        )}
      </Trigger>
      {invite && (
        <InvitationToast>
          <NotificationIcon notification={invite} />
          <span role="status">{invite.message}</span>
          {invite.action && (
            <NotificationAction type="button" onClick={() => runAction(invite)}>
              {invite.action.label}
            </NotificationAction>
          )}
        </InvitationToast>
      )}
      {listOpen && (
        <Popup id={listId} aria-label={t("通知")}>
          <header>
            <b>{t("通知")}</b>
            <button
              type="button"
              disabled={unreadCount === 0}
              onClick={() => markRead()}
            >
              {t("清除未读")}
            </button>
          </header>
          <PanelBody>
            {items.length === 0 ? (
              <Empty>{t("暂无通知")}</Empty>
            ) : (
              items.map((item) => (
                <Row key={item.id} $unread={item.unread}>
                  <NotificationIcon notification={item} />
                  <div>
                    {item.message}
                    {item.action && (
                      <NotificationAction
                        type="button"
                        onClick={() => runAction(item)}
                      >
                        {item.action.label}
                      </NotificationAction>
                    )}
                  </div>
                  {item.unread ? (
                    <button
                      type="button"
                      aria-label={t("标为已读")}
                      onClick={() => markRead(item.id)}
                    >
                      <svg
                        aria-hidden="true"
                        width="14"
                        height="14"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      >
                        <path d="m4 4 8 8m0-8-8 8" />
                      </svg>
                    </button>
                  ) : (
                    <span />
                  )}
                </Row>
              ))
            )}
          </PanelBody>
        </Popup>
      )}
    </Dock>
  );
}

const NotificationAction = styled.button`
  margin-inline-start: 8px;
  padding: 0;
  border: 0;
  color: #8debd8;
  background: none;
  text-decoration: underline;
  white-space: nowrap;
`;

const InvitationToast = styled.div`
  position: fixed;
  z-index: 12;
  top: calc(env(safe-area-inset-top, 0px) + 52px);
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 8px;
  width: max-content;
  max-width: calc(100vw - 32px);
  box-sizing: border-box;
  padding: 8px 12px;
  border: 1px solid #3e897d;
  border-radius: 8px;
  background: #091629;
  color: #e8f2ff;
  box-shadow: 0 5px 22px #0007;
`;

const Dock = styled.div`
  position: relative;
  pointer-events: auto;
  font:
    13px/1.45 system-ui,
    "PingFang SC",
    sans-serif;
  button {
    cursor: pointer;
    font: inherit;
  }
  button:focus-visible {
    outline: 2px solid #77f4dc;
    outline-offset: 1px;
  }
  button:disabled {
    cursor: default;
    opacity: 0.45;
  }
`;

const Trigger = styled.button`
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  background: linear-gradient(115deg, #0e3038f5, #0b192ff5);
  color: #98ffe6;
  border: 1px solid #378783;
  border-radius: 10px;
  &:hover,
  &[aria-expanded="true"] {
    border-color: #77f4dc;
  }
  strong {
    position: absolute;
    top: -6px;
    right: -6px;
    min-width: 16px;
    height: 16px;
    padding: 0 4px;
    border-radius: 8px;
    background: #e23b3b;
    color: #fff;
    font-size: 11px;
    font-weight: 700;
    line-height: 16px;
    text-align: center;
  }
`;

const Popup = styled.section`
  ${mapPanel}
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  width: min(304px, calc(100vw - 32px));
  max-height: min(420px, 100dvh - 114px);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  padding: 10px 12px;
  &::before {
    content: "";
    position: absolute;
    inset: -7px 0 auto;
    height: 7px;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 6px;
    font-size: 14px;
  }
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: #9acacb;
    background: transparent;
    border: none;
    border-radius: 5px;
    padding: 4px;
    font-size: 12px;
  }
  button:hover:not(:disabled) {
    color: #98ffe6;
    background: #1c3952;
  }
`;

const Row = styled.div<{ $unread: boolean }>`
  display: grid;
  grid-template-columns: 26px minmax(0, 1fr) 24px;
  gap: 8px;
  align-items: center;
  padding: 8px 0;
  border-top: 1px solid #354162;
  font-size: 13px;
  color: ${({ $unread }) => ($unread ? "#f0f6ff" : "#8aa0b5")};
  overflow-wrap: anywhere;
  a,
  u {
    color: #77f4dc;
    cursor: pointer;
    text-underline-offset: 3px;
  }
`;

const Empty = styled.div`
  padding: 18px 0 10px;
  color: #8aa0b5;
  text-align: center;
  font-size: 12px;
`;

const Icon = styled.span<{ $alert: boolean }>`
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 7px;
  background: ${({ $alert }) => ($alert ? "#462633" : "#10343e")};
  color: ${({ $alert }) => ($alert ? "#ffab94" : "#77f4dc")};
  img {
    width: 19px;
    height: 19px;
    object-fit: contain;
  }
`;
