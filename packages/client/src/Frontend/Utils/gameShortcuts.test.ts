import { describe, expect, it } from "vitest";

import { gameShortcuts, matchesShortcut } from "./gameShortcuts";

const press = (key: string, extra = {}) => ({
  key,
  repeat: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...extra,
});

describe("game shortcuts", () => {
  it("gives every shortcut its own key", () => {
    const keys = Object.values(gameShortcuts).map(({ key }) => key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("accepts either letter case", () => {
    expect(matchesShortcut(press("h"), "h")).toBe(true);
    expect(matchesShortcut(press("H"), "h")).toBe(true);
    expect(matchesShortcut(press("j"), "h")).toBe(false);
  });

  it("ignores held keys and browser key combinations", () => {
    for (const extra of [
      { repeat: true },
      { ctrlKey: true },
      { metaKey: true },
      { altKey: true },
    ])
      expect(matchesShortcut(press("s", extra), "s")).toBe(false);
  });
});
