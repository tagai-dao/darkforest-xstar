import { afterEach, expect, it, vi } from "vitest";
import { gameShortcuts } from "./gameShortcuts";
import {
  assignPlanetShortcut,
  planetShortcutIssue,
  readPlanetShortcuts,
} from "./planetShortcuts";

const first = "1".repeat(64);
const second = "2".repeat(64);

afterEach(() => vi.unstubAllGlobals());

it("accepts single letters and digits and rejects system keys", () => {
  for (const key of ["0", "9", "r", ""])
    expect(planetShortcutIssue(key)).toBeUndefined();
  for (const key of ["12", "?", "中"])
    expect(planetShortcutIssue(key)).toBe("invalid");
  for (const { key } of Object.values(gameShortcuts))
    expect(planetShortcutIssue(key)).toBe("reserved");
});

it("transfers a used key to the new planet and releases its previous key", () => {
  const third = "3".repeat(64);
  const shortcuts = { [first]: "r", [second]: "7", [third]: "9" };
  const next = assignPlanetShortcut(shortcuts, second, "r");
  expect(next).toEqual({ [second]: "r", [third]: "9" });
  expect(assignPlanetShortcut(next, second, "h")).toBe(next);
  expect(assignPlanetShortcut(next, second, "")).toEqual({ [third]: "9" });
});

it("loads only valid assignments in the requested storage scope", () => {
  const scope = "df.planetShortcuts:31337:world:player";
  const saved = {
    [first]: "R",
    [second]: "r",
    ["3".repeat(64)]: "H",
    bad: "9",
  };
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => (key === scope ? JSON.stringify(saved) : null),
  });
  expect(readPlanetShortcuts(scope)).toEqual({ [first]: "r" });
  expect(readPlanetShortcuts("another player")).toEqual({});
});
