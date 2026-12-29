import {
  queuedGameActions,
  subscribeOrderQueue,
} from "@backend/BrowserWallet/orderQueue";
import {
  pendingAction,
  subscribePending,
} from "@backend/BrowserWallet/pending";
import { useSyncExternalStore } from "react";

export function usePendingOrder() {
  return useSyncExternalStore(subscribePending, pendingAction);
}

export const useBrowserPending = usePendingOrder;

export function useQueuedGameActions() {
  return useSyncExternalStore(subscribeOrderQueue, queuedGameActions);
}
