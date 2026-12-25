/** 新界面只认这几个键。帮助面板的列表也从这里读，避免说明和实际按键对不上。 */
export const gameShortcuts = {
  help: { key: "h", label: "打开、关闭帮助" },
  actionHistory: { key: "a", label: "显示、隐藏底部动作记录" },
  gameInfo: { key: "i", label: "展开、收起游戏信息" },
  settings: { key: "s", label: "打开、关闭游戏设置" },
  planets: { key: "p", label: "打开、关闭我的星球" },
  artifacts: { key: "o", label: "打开、关闭神器" },
  notifications: { key: "n", label: "打开、关闭通知" },
  guild: { key: "g", label: "打开、关闭公会" },
} as const;

export type GameShortcut = keyof typeof gameShortcuts;

type KeyPress = Pick<
  KeyboardEvent,
  "key" | "repeat" | "ctrlKey" | "metaKey" | "altKey"
>;

/** 长按只算一次。带 Ctrl、Cmd、Alt 的组合键留给浏览器，例如 Cmd+S。 */
export function matchesShortcut(event: KeyPress, key: string): boolean {
  return (
    !event.repeat &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    event.key.toLowerCase() === key
  );
}
