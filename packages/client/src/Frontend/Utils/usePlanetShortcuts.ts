import { EMPTY_ADDRESS } from "@df/constants";
import { isLocatable } from "@df/gamelogic";
import type { LocationId } from "@df/types";
import { useMUD } from "@mud/MUDContext";
import { useMemo, useState } from "react";
import { useUIManager } from "./AppHooks";
import { matchesShortcut } from "./gameShortcuts";
import {
  assignPlanetShortcut,
  readPlanetShortcuts,
  type PlanetShortcuts,
} from "./planetShortcuts";
import { useGameKeyPress } from "./useGameShortcut";

const PLANET_SHORTCUT_VISIBLE_RADII = 14;

export type PlanetShortcutControls = {
  bindings: PlanetShortcuts;
  assign: (planetId: LocationId, key: string) => void;
};

export function usePlanetShortcuts(
  mapInputReady: boolean,
  onNavigate: () => void,
): PlanetShortcutControls {
  const uiManager = useUIManager();
  const {
    network: { publicClient, worldAddress },
  } = useMUD();
  const account = uiManager.getAccount()?.toLowerCase();
  const storageKey = `df.planetShortcuts:${publicClient.chain.id}:${worldAddress.toLowerCase()}:${account}`;
  const saved = useMemo(() => readPlanetShortcuts(storageKey), [storageKey]);
  const [state, setState] = useState<{
    storageKey: string;
    bindings: PlanetShortcuts;
  }>();
  const bindings = state?.storageKey === storageKey ? state.bindings : saved;

  function ownedPlanet(id: LocationId) {
    const planet = uiManager.getPlanetWithId(id);
    if (
      account !== EMPTY_ADDRESS &&
      isLocatable(planet) &&
      !planet.destroyed &&
      planet.owner.toLowerCase() === account
    )
      return planet;
  }

  useGameKeyPress((event) => {
    if (!mapInputReady) return;
    const binding = Object.entries(bindings).find(([, key]) =>
      matchesShortcut(event, key),
    );
    if (!binding) return;
    const planet = ownedPlanet(binding[0] as LocationId);
    if (!planet) return;
    event.preventDefault();
    uiManager.centerPlanet(planet, PLANET_SHORTCUT_VISIBLE_RADII);
    onNavigate();
  });

  function assign(planetId: LocationId, key: string) {
    if (!ownedPlanet(planetId)) return;
    const next = assignPlanetShortcut(bindings, planetId, key);
    if (next === bindings) return;
    setState({ storageKey, bindings: next });
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // 存储不可用时，本次页面仍然可以使用快捷键。
    }
  }

  return { bindings, assign };
}
