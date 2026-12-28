import { gameShortcuts } from "./gameShortcuts";

export type PlanetShortcuts = Record<string, string>;

const reservedKeys = new Set<string>(
  Object.values(gameShortcuts).map(({ key }) => key),
);

export function planetShortcutIssue(key: string) {
  if (key === "") return;
  if (!/^[a-z0-9]$/.test(key)) return "invalid";
  if (reservedKeys.has(key)) return "reserved";
}

export function assignPlanetShortcut(
  shortcuts: PlanetShortcuts,
  planetId: string,
  key: string,
): PlanetShortcuts {
  if (planetShortcutIssue(key)) return shortcuts;
  const next = { ...shortcuts };
  delete next[planetId];
  if (key) {
    for (const [id, value] of Object.entries(next)) {
      if (value === key) delete next[id];
    }
    next[planetId] = key;
  }
  return next;
}

export function readPlanetShortcuts(storageKey: string): PlanetShortcuts {
  const shortcuts: PlanetShortcuts = {};
  try {
    const saved: unknown = JSON.parse(
      localStorage.getItem(storageKey) ?? "null",
    );
    if (!saved || typeof saved !== "object") return shortcuts;
    for (const [id, value] of Object.entries(saved)) {
      if (!/^[0-9a-f]{64}$/.test(id) || typeof value !== "string") continue;
      const key = value.toLowerCase();
      if (
        key &&
        !planetShortcutIssue(key) &&
        !Object.values(shortcuts).includes(key)
      )
        shortcuts[id] = key;
    }
  } catch {
    // 本地存储不可用或存档格式无效时，从空配置开始。
  }
  return shortcuts;
}
