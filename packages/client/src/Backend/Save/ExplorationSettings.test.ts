import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { areaExploration, explorationAreaKey } from "./ExplorationArea";
import { readExploration, saveExploration } from "./ExplorationSettings";

const wallet = "0x2222222222222222222222222222222222222222";
const oldGame = {
  chainId: 31337,
  world: "0x1111111111111111111111111111111111111111",
};
const newGame = {
  chainId: 31337,
  world: "0x3333333333333333333333333333333333333333",
};

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  });
});
afterEach(() => vi.unstubAllGlobals());

it("pauses only the current round and ignores the old shared pause", () => {
  localStorage.setItem("df.exploration", '{"cores":8,"paused":true}');
  expect(readExploration(newGame, wallet)).toEqual({
    cores: 8,
    pattern: "螺旋探索",
    paused: false,
  });
  saveExploration(oldGame, wallet, { paused: true });
  expect(readExploration(oldGame, wallet).paused).toBe(true);
  expect(readExploration(newGame, wallet).paused).toBe(false);
  saveExploration(oldGame, wallet, { paused: false });
  expect(readExploration(oldGame, wallet).paused).toBe(false);
});

it("falls back to spiral without an area and keeps the other round's area", () => {
  localStorage.setItem(
    explorationAreaKey(oldGame, wallet),
    JSON.stringify({ left: 0, bottom: 0, right: 64, top: 64 }),
  );
  saveExploration(oldGame, wallet, { pattern: areaExploration });
  expect(readExploration(newGame, wallet).pattern).toBe("螺旋探索");
  // 在新局改线程数，不影响旧局的探索方式。
  saveExploration(newGame, wallet, { cores: 2 });
  expect(readExploration(oldGame, wallet)).toMatchObject({
    cores: 2,
    pattern: areaExploration,
  });
});
