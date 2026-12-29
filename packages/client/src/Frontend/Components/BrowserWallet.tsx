import UIEmitter, { UIEmitterEvent } from "../Utils/UIEmitter";
import { useEffect, useState, useSyncExternalStore } from "react";
import styled from "styled-components";
import { getAddress, parseEther } from "viem";
import {
  grantState,
  isProxyPaused,
  renewUnlock,
  restoreBrowser,
  subscribe,
  switchSession,
  announce,
  getNotice,
  matches,
  unlockedSession,
} from "@backend/BrowserWallet/session";
import { t } from "../i18n/locale";
import { useUIManager } from "../Utils/AppHooks";
import { DFZIndex } from "../Utils/constants";

export const StatusBar = styled.div`
  position: fixed;
  top: 12px;
  right: 16px;
  z-index: ${DFZIndex.TooltipPopup};
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  pointer-events: none;
  > * {
    pointer-events: auto;
  }
`;
export const StatusStack = styled.div`
  position: fixed;
  top: 12px;
  right: 16px;
  z-index: 6;
  width: min(288px, calc(100vw - 32px));
  max-height: calc(100dvh - 70px);
  body:has([data-guide-panel="planet-details"]) & {
    max-height: min(45dvh, max(164px, 100dvh - 450px));
  }
  display: flex;
  flex-direction: column;
  gap: 8px;
  pointer-events: none;
  > * {
    pointer-events: auto;
  }
  > [data-public-status]:first-child {
    // 上面那一行留给授权按钮和通知铃铛。
    margin-top: 40px;
  }
`;
const Badge = styled.button`
  align-self: flex-end;
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
  cursor: pointer;
  box-sizing: border-box;
  background: linear-gradient(115deg, #0e3038f5, #0b192ff5);
  color: #98ffe6;
  max-width: 100%;
  border: 1px solid #458f8b;
  border-radius: 10px;
  padding: 7px 11px;
  font:
    500 13px/1.4 system-ui,
    sans-serif;
  text-align: left;
  &:hover,
  &:focus-visible {
    border-color: #82f2df;
    background: #113944;
  }
  &::before {
    content: "";
    width: 6px;
    height: 6px;
    flex: none;
    border-radius: 50%;
    background: currentColor;
    box-shadow: 0 0 8px #7effde88;
  }
  &::after {
    content: "";
    width: 6px;
    height: 6px;
    flex: none;
    border: solid currentColor;
    border-width: 1px 1px 0 0;
    transform: rotate(45deg);
  }
  span {
    overflow-wrap: anywhere;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
`;
export function WalletStatus() {
  const message = useSyncExternalStore(subscribe, getNotice);
  const s = useSyncExternalStore(subscribe, unlockedSession);
  const paused = useSyncExternalStore(subscribe, isProxyPaused);
  const ui = useUIManager();
  useEffect(() => {
    const player = ui.getAccount();
    const world = ui.getContractAddress();
    if (!player) return;
    const scope = { player: getAddress(player), world: getAddress(world) };
    const current = unlockedSession();
    if (current && matches(current, scope)) return;
    if (current) switchSession();
    let cancelled = false;
    void restoreBrowser(scope)
      .then((next) => {
        if (!cancelled && next && !unlockedSession()) switchSession(next);
      })
      .catch(() => {
        if (!cancelled && !unlockedSession()) announce(t("请重新解锁"));
      });
    return () => {
      cancelled = true;
    };
  }, [ui]);
  const [shown, setShown] = useState("");
  useEffect(() => {
    setShown(message);
    const timer = setTimeout(() => setShown(""), 8000);
    return () => clearTimeout(timer);
  }, [message]);
  useEffect(() => {
    if (!s) return;
    if (
      ui.getAccount()?.toLowerCase() !== s.player.toLowerCase() ||
      ui.getContractAddress().toLowerCase() !== s.world.toLowerCase()
    ) {
      switchSession();
      return;
    }
    const check = async () => {
      try {
        // 页面一直开着也算在玩，顺便续期。电脑休眠超过 3 天则在这里锁定。
        const remembered = await renewUnlock(s.player, s.account.address);
        if (unlockedSession() !== s) return;
        if (!remembered) {
          switchSession();
          announce(t("请重新解锁"));
          return;
        }
        const grant = await grantState(s, s.account.address);
        if (unlockedSession() !== s) return;
        if (!grant.authorized) {
          // 只是本局失效，其他局可能还在用，免密记录留着。
          switchSession();
          announce(t("授权已失效"));
        } else if (!isProxyPaused() && grant.balance < parseEther("0.00005"))
          announce(t("Gas 不足"));
      } catch {
        if (unlockedSession() === s) announce(t("暂时无法读取"));
      }
    };
    void check();
    const timer = setInterval(check, 30000);
    return () => clearInterval(timer);
  }, [s, ui]);
  const label = paused ? t("代理钱包已暂停") : shown || t("浏览器已授权");
  return shown || s ? (
    <Badge
      type="button"
      title={`${label} · ${t("钱包与授权")}`}
      aria-label={`${label} · ${t("钱包与授权")}`}
      onClick={() =>
        UIEmitter.getInstance().emit(UIEmitterEvent.OpenWalletSettings)
      }
    >
      <span role="status">{label}</span>
    </Badge>
  ) : null;
}
