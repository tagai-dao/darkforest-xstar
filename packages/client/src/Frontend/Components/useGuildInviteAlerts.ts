import { t } from "@frontend/i18n/locale";
import { getComponentValue } from "@latticexyz/recs";
import { encodeEntity } from "@latticexyz/store-sync/recs";
import { useMUD } from "@mud/MUDContext";
import { useEffect, useMemo, useRef } from "react";
import type { Address } from "viem";
import NotificationManager, {
  NotificationType,
} from "../Game/NotificationManager";
import { usePanelSeen } from "../Utils/usePanelSeen";
import { useGuildInvitations } from "./GuildOrderPanel";

export function useGuildInviteAlerts(
  scope: string,
  account: Address | undefined,
  ready: boolean,
  open: boolean,
  openGuild: () => void,
) {
  const {
    components: { GuildName },
  } = useMUD();
  const guildIds = useGuildInvitations(account);
  const ids = useMemo(() => guildIds.map(String), [guildIds]);
  const seen = usePanelSeen(
    `df.guildInvites.seen:${scope}`,
    ids,
    open,
    ready,
    true,
  );
  const previous = useRef<{ scope: string; ids: ReadonlySet<number> }>();
  const openGuildRef = useRef(openGuild);
  openGuildRef.current = openGuild;

  useEffect(() => {
    if (!ready) return;
    const prior = previous.current;
    previous.current = { scope, ids: new Set(guildIds) };
    const notifications = NotificationManager.getInstance();
    for (const id of guildIds) {
      const notificationId = `guild-invite:${scope}:${id}`;
      // 初次同步的待处理邀请只亮红点，实时新增才弹通知。
      if (prior?.scope === scope && !prior.ids.has(id)) {
        const entity = encodeEntity(GuildName.metadata.keySchema, { id });
        const name =
          getComponentValue(GuildName, entity)?.name || t("公会 #{0}", id);
        notifications.notify(
          NotificationType.GuildInvitation,
          t("收到来自 {0} 的公会邀请", name),
          notificationId,
          { label: t("查看邀请"), onClick: () => openGuildRef.current() },
        );
      }
      if (open) notifications.clearNotification(notificationId);
    }
  }, [GuildName, guildIds, open, ready, scope]);

  return ready && !open && ids.some((id) => !seen.has(id));
}
