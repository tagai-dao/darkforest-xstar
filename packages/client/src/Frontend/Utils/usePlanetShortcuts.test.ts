import { EMPTY_ADDRESS } from "@df/constants";
import type { LocationId } from "@df/types";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";

import {
  type PlanetShortcutControls,
  usePlanetShortcuts,
} from "./usePlanetShortcuts";

const account = "0x" + "1".repeat(40);
const own = "1".repeat(64) as LocationId;
const other = "2".repeat(64) as LocationId;
const neutral = "3".repeat(64) as LocationId;
const owners = {
  [own]: account,
  [other]: "0x" + "2".repeat(40),
  [neutral]: EMPTY_ADDRESS,
};
const centerPlanet = vi.fn();
let press: (event: KeyboardEvent) => void;

vi.mock("@mud/MUDContext", () => ({
  useMUD: () => ({
    network: { publicClient: { chain: { id: 1 } }, worldAddress: "world" },
  }),
}));
vi.mock("./AppHooks", () => ({
  useUIManager: () => ({
    getAccount: () => account,
    centerPlanet,
    getPlanetWithId: (locationId: LocationId) => ({
      locationId,
      location: {},
      owner: owners[locationId],
    }),
  }),
}));
vi.mock("./useGameShortcut", () => ({
  useGameKeyPress: (handler: typeof press) => {
    press = handler;
  },
}));

afterEach(() => vi.unstubAllGlobals());

it("moves a shortcut between owned, foreign and neutral planets across reloads", () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: storage.get.bind(storage),
    setItem: storage.set.bind(storage),
  });
  let controls!: PlanetShortcutControls;
  function Harness() {
    controls = usePlanetShortcuts(true, vi.fn());
    return null;
  }
  renderToStaticMarkup(createElement(Harness));
  for (const id of [own, other, neutral, own]) {
    controls.assign(id, "r");
    renderToStaticMarkup(createElement(Harness));
    expect(controls.bindings).toEqual({ [id]: "r" });
    centerPlanet.mockClear();
    press({ key: "R", preventDefault: vi.fn() } as unknown as KeyboardEvent);
    expect(centerPlanet).toHaveBeenCalledWith(
      expect.objectContaining({ locationId: id }),
      expect.any(Number),
    );
  }
});
