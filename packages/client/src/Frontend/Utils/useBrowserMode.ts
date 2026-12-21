import {
  identity,
  localGame,
  copyMode,
  subscribeMode,
} from "@backend/BrowserWallet/tagai";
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
  const copying = useSyncExternalStore(subscribeMode, () => copyMode);
  if (localGame) return !copying && !!identity();
  return Boolean(
    active &&
      active.player.toLowerCase() === ui.getAccount()?.toLowerCase() &&
      active.world.toLowerCase() === ui.getContractAddress().toLowerCase(),
  );
}

export function useBrowserPending() {
  const direct = useBrowserMode();
  const action = useSyncExternalStore(subscribePending, pendingAction);
  return direct ? action : undefined;
}
