import { localGame } from "@backend/BrowserWallet/tagai";
import {
  pendingAction,
  subscribePending,
} from "@backend/BrowserWallet/pending";
import { useSyncExternalStore } from "react";
import { session, subscribe } from "@backend/BrowserWallet/session";
import { useUIManager } from "./AppHooks";

export function useBrowserMode() {
  const ui = useUIManager();
  const active = useSyncExternalStore(subscribe, session);
  if (localGame) return true;
  return Boolean(
    active &&
      active.player.toLowerCase() === ui.getAccount()?.toLowerCase() &&
      active.world.toLowerCase() === ui.getContractAddress().toLowerCase(),
  );
}

export function usePendingOrder() {
  return useSyncExternalStore(subscribePending, pendingAction);
}

export function useBrowserPending() {
  const direct = useBrowserMode();
  const action = usePendingOrder();
  return direct ? action : undefined;
}
