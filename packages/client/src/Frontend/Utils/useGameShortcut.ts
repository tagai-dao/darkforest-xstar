import { Setting } from "@df/types";
import { useEffect, useRef } from "react";

import { useUIManager } from "./AppHooks";
import {
  type GameShortcut,
  gameShortcuts,
  matchesShortcut,
} from "./gameShortcuts";
import { useBooleanSetting } from "./SettingsHooks";

/** 这些 input 不接收文字，焦点停在上面时快捷键仍然可用。 */
const nonTextInputs = ["checkbox", "radio", "range", "button"];

function isTyping(event: KeyboardEvent): boolean {
  // 自定义输入框在 shadow DOM 里，要从事件路径取真正的输入元素。
  const target = event.composedPath()[0];
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement) {
    return !nonTextInputs.includes(target.type);
  }
  return (
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.isContentEditable
  );
}

/**
 * 监听一个新界面快捷键。设置里勾选“禁用默认快捷键”后全部失效。
 *
 * @param ownsDialog 当前打开的模态弹窗是否归这个快捷键管。
 *   有其他模态弹窗（例如钱包确认）时，不在它背后打开面板。
 */
export function useGameShortcut(
  shortcut: GameShortcut,
  onPress: () => void,
  ownsDialog = false,
) {
  useGameKeyPress((event) => {
    if (matchesShortcut(event, gameShortcuts[shortcut].key)) onPress();
  }, ownsDialog);
}

export function useGameKeyPress(
  onPress: (event: KeyboardEvent) => void,
  ownsDialog = false,
) {
  const [disabled] = useBooleanSetting(
    useUIManager(),
    Setting.DisableDefaultShortcuts,
  );
  // 始终调用最新的回调，不必每次渲染都重新绑定监听。
  const latest = useRef({ onPress, ownsDialog });
  latest.current = { onPress, ownsDialog };

  useEffect(() => {
    if (disabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || isTyping(event))
        return;
      const current = latest.current;
      if (!current.ownsDialog && document.querySelector("dialog[open]")) return;
      current.onPress(event);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [disabled]);
}
