import { t } from "@frontend/i18n/locale";

import type { GameUIManager } from "../GameLogic/GameUIManager";
import { describeOrderError } from "./orderFailure";
import type { Order } from "./orders";
import { pendingAction, waitForPendingIdle } from "./pending";
import type { MoveIntent } from "./queuedMove";
import { announce } from "./session";

export type QueuedGameAction = {
  id: string;
  time: string;
  action: string;
  status: "queued" | "preparing";
  from?: string;
  to?: string;
  amount?: string;
  material?: number;
  branch?: "防御" | "射程" | "速度";
  item?: string;
};

export type QueueItem = QueuedGameAction & {
  ui: GameUIManager;
  text: string;
  order: Order;
  intent?: MoveIntent;
  pendingKey: string;
  cancelled: boolean;
  sent: boolean;
};

const queuedCalls = new Set([
  "df__move",
  "df__moveBls",
  "df__revertMove",
  "df__upgradePlanet",
  "df__addJunk",
  "df__addJunkBls",
  "df__clearJunk",
  "df__withdrawSilver",
  "df__withdrawMaterial",
  "df__withdrawResources",
  "df__prospectPlanet",
  "df__findArtifactBls",
  "df__findingArtifact",
  "df__chargeArtifact",
  "df__activateArtifact",
  "df__shutdownArtifact",
  "destroy",
  "destroyBls",
]);

const listeners = new Set<() => void>();
const items: QueueItem[] = [];
let snapshot: QueuedGameAction[] = [];
let pumping = false;
let sequence = 0;
let runner: ((item: QueueItem) => Promise<void>) | undefined;

export function isQueuedGameCall(call: string) {
  return queuedCalls.has(call);
}

export function subscribeOrderQueue(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function refreshSnapshot() {
  snapshot = items
    .filter((item) => !item.cancelled && !item.sent)
    .map(
      ({
        id,
        time,
        action,
        status,
        from,
        to,
        amount,
        material,
        branch,
        item,
      }) => ({
        id,
        time,
        action,
        status,
        from,
        to,
        amount,
        material,
        branch,
        item,
      }),
    );
}

function notify() {
  refreshSnapshot();
  for (const listener of listeners) listener();
}

export function notifyOrderQueue() {
  notify();
}

export function queuedGameActions(): QueuedGameAction[] {
  return snapshot;
}

export function setQueuedOrderRunner(next: (item: QueueItem) => Promise<void>) {
  runner = next;
}

export function cancelQueuedAction(id: string) {
  const item = items.find((entry) => entry.id === id);
  // 已经广播的交易不能从队列里撤回。准备中但尚未发出的操作仍可取消。
  if (!item || item.cancelled || item.sent) return false;
  if (item.status !== "queued" && item.status !== "preparing") return false;
  item.cancelled = true;
  notify();
  return true;
}

export function markQueueBroadcast() {
  const item = items[0];
  if (!item || item.status !== "preparing" || item.sent) return;
  item.sent = true;
  notify();
}

export function enqueueGameOrder(
  ui: GameUIManager,
  text: string,
  order: Order,
  pendingKey: string,
  display: Omit<QueuedGameAction, "id" | "time" | "status">,
  intent?: MoveIntent,
) {
  const item: QueueItem = {
    id: `q${++sequence}`,
    time: new Date().toISOString(),
    status: "queued",
    pendingKey,
    ...display,
    ui,
    text,
    order,
    intent,
    cancelled: false,
    sent: false,
  };
  items.push(item);
  notify();
  void pump();
  return item.id;
}

export function resetOrderQueue() {
  items.length = 0;
  pumping = false;
  notify();
}

function announceCancel() {
  announce(t("已取消操作"));
}

async function pump() {
  if (pumping) return;
  pumping = true;
  try {
    while (items.length) {
      const item = items[0];
      if (item.cancelled) {
        items.shift();
        notify();
        announceCancel();
        continue;
      }
      // 出生、授权等非队列操作占用锁时，游戏队列先等着。
      if (pendingAction()) {
        await waitForPendingIdle();
        continue;
      }
      item.status = "preparing";
      notify();
      try {
        if (!runner) throw Error(t("请交给 Agent 操作"));
        await runner(item);
      } catch (error) {
        if (item.cancelled) {
          announceCancel();
        } else if (pendingAction()) {
          // 锁被别的操作抢走时，把这一笔放回队首再等。
          item.status = "queued";
          notify();
          continue;
        } else {
          announce(describeOrderError(error));
        }
      }
      items.shift();
      notify();
    }
  } finally {
    pumping = false;
  }
}

export function currentQueueItem() {
  return items[0];
}
