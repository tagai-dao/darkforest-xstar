import { Setting } from "@df/types";
import { t } from "@frontend/i18n/locale";
import { useEffect, useId, useRef, useState } from "react";
import styled from "styled-components";

import type { NotificationInfo } from "../Game/NotificationManager";
import NotificationManager, {
  NotificationManagerEvent,
  NotificationType,
} from "../Game/NotificationManager";
import { mapPanel, PanelBody } from "../Styles/mapPanel";
import { useUIManager } from "../Utils/AppHooks";
import { DFZIndex } from "../Utils/constants";

function NotificationIcon({
  notification,
}: {
  notification: NotificationInfo;
}) {
  const { type } = notification;
  const alert =
    type === NotificationType.PlanetAttacked ||
    type === NotificationType.PlanetLost ||
    type === NotificationType.TxInitError ||
    type === NotificationType.BalanceEmpty;
  const path = (
    {
      [NotificationType.CanUpgrade]: "m5 12 7-7 7 7M5 19l7-7 7 7",
      [NotificationType.PlanetAttacked]:
        "M12 3 4 6v5q0 6 8 10 8-4 8-10V6zM12 8v4m0 3v.1",
      [NotificationType.PlanetLost]:
        "M12 3 4 6v5q0 6 8 10 8-4 8-10V6zM9 9l6 6m0-6-6 6",
      [NotificationType.PlanetWon]: "M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0",
      [NotificationType.PlanetSupportedByGuild]:
        "M12 3 4 6v5q0 6 8 10 8-4 8-10V6zM12 8v7m-3.5-3.5h7",
      [NotificationType.Generic]:
        "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 11v5m0-9v.1",
    } as Partial<Record<NotificationType, string>>
  )[type];
  return (
    <Icon aria-hidden="true" $alert={alert}>
      {path ? (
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
      ) : (
        notification.icon
      )}
    </Icon>
  );
}

export function NotificationsPane() {
  const [notifs, setNotifs] = useState<Array<NotificationInfo>>([]);

  const uiManager = useUIManager();

  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const open = pinned || hovered;
  const close = () => {
    setPinned(false);
    setHovered(false);
  };

  useEffect(() => {
    if (!open) return;
    if (!notifs.length) {
      close();
      return;
    }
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
  }, [open, notifs.length]);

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

      setNotifs((arr) => [
        notif,
        ...arr.filter((item) => item.id !== notif.id),
      ]);
    };

    const clearNotif = (id: string) => {
      setNotifs((arr) => arr.filter((n) => n.id !== id));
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
  }, [uiManager]);

  if (!notifs.length) return null;
  return (
    <Dock ref={root} onMouseLeave={() => setHovered(false)}>
      <Trigger
        ref={toggle}
        type="button"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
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
        {t("通知")}
        <strong aria-live="polite">{notifs.length}</strong>
      </Trigger>
      {open && (
        <Popup id={listId} aria-label={t("通知")}>
          <header>
            <b>{t("通知")}</b>
            <button type="button" onClick={() => setNotifs([])}>
              {t("清空通知")}
            </button>
          </header>
          <PanelBody>
            {notifs.map((item) => (
              <Row key={item.id}>
                <NotificationIcon notification={item} />
                <div>{item.message}</div>
                <button
                  type="button"
                  aria-label={t("移除此通知")}
                  onClick={() =>
                    setNotifs((items) => items.filter((n) => n.id !== item.id))
                  }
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
              </Row>
            ))}
          </PanelBody>
        </Popup>
      )}
    </Dock>
  );
}

const Dock = styled.div`
  position: fixed;
  top: 52px;
  right: 348px;
  z-index: ${DFZIndex.TooltipPopup};
  pointer-events: auto;
  font:
    13px/1.45 system-ui,
    "PingFang SC",
    sans-serif;
  @media (max-width: 680px) {
    top: 8px;
    right: 16px;
  }
  button {
    cursor: pointer;
    font: inherit;
  }
  button:focus-visible {
    outline: 2px solid #77f4dc;
    outline-offset: 1px;
  }
`;

const Trigger = styled.button`
  display: flex;
  align-items: center;
  gap: 7px;
  height: 34px;
  padding: 0 9px;
  margin-left: auto;
  background: linear-gradient(115deg, #0e3038f5, #0b192ff5);
  color: #98ffe6;
  border: 1px solid #378783;
  border-radius: 10px;
  &:hover,
  &[aria-expanded="true"] {
    border-color: #77f4dc;
  }
  strong {
    min-width: 19px;
    padding: 0 5px;
    border-radius: 6px;
    background: #77f4dc;
    color: #092329;
    font-size: 12px;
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
  button:hover {
    color: #98ffe6;
    background: #1c3952;
  }
`;

const Row = styled.div`
  display: grid;
  grid-template-columns: 26px minmax(0, 1fr) 24px;
  gap: 8px;
  align-items: center;
  padding: 8px 0;
  border-top: 1px solid #354162;
  font-size: 13px;
  color: #dceafa;
  overflow-wrap: anywhere;
  a,
  u {
    color: #77f4dc;
    cursor: pointer;
    text-underline-offset: 3px;
  }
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
