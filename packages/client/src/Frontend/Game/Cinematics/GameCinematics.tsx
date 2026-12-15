import { confirmedExchange } from "@backend/BrowserWallet/exchange";
import { audioContext } from "@backend/GameLogic/effectSound";
import { EMPTY_ADDRESS } from "@df/constants";
import { PlanetType, Setting } from "@df/types";
import { t } from "@frontend/i18n/locale";
import { getComponentValue } from "@latticexyz/recs";
import { encodeEntity } from "@latticexyz/store-sync/recs";
import { useMUD } from "@mud/MUDContext";
import { useCallback, useEffect, useRef, useState } from "react";

import { useUIManager } from "../../Utils/AppHooks";
import {
  useBooleanSetting,
  useNumberSetting,
  useSetting,
} from "../../Utils/SettingsHooks";
import Viewport from "../Viewport";
import { ChainEvents } from "./chainEvents";
import {
  Director,
  kinds,
  type Notice,
  type Playback,
  type Shot,
} from "./director";
import { FleetEffect } from "./FleetEffect";
import { Player } from "./Player";
import { Settings } from "./Settings";

export function GameCinematics({
  ready,
  historySetting,
  blocked,
}: {
  ready: boolean;
  historySetting?: [boolean, (visible: boolean) => void];
  blocked: boolean;
}) {
  const ui = useUIManager();
  const { network } = useMUD();
  const [director] = useState(() => new Director());
  const [run, setRun] = useState<Playback>();
  const [music, toggleMusic] = useBooleanSetting(
    ui,
    Setting.BackgroundMusicEnabled,
  );
  const [volume, setVolume] = useNumberSetting(
    ui,
    Setting.BackgroundMusicVolume,
  );
  const [effects, toggleEffects] = useBooleanSetting(
    ui,
    Setting.EffectsEnabled,
  );
  const [fxVolume, setFxVolume] = useNumberSetting(ui, Setting.EffectsVolume);
  const [off, save] = useSetting(ui, Setting.DisabledAnimations);
  const disabled = kinds.filter((k) => off.split(",").includes(k));
  const preferences = useRef({ disabled, blocked });
  preferences.current = { disabled, blocked };
  const player = ui.getAccount() as `0x${string}` | undefined;
  const start = useCallback(
    (shot: Shot) => {
      const view = Viewport.instance;
      const fleet = shot.kind === "attack" || shot.kind === "support";
      const available =
        !document.hidden &&
        !preferences.current.blocked &&
        (fleet ? !!view : !view?.isPanning && !view?.mousedownCoords);
      const accepted = director.offer(
        shot,
        !!shot.preview || !preferences.current.disabled.includes(shot.kind),
        available,
      );
      if (accepted) setRun(accepted);
    },
    [director],
  );
  const skip = useCallback(() => {
    if (run) director.skip(run);
  }, [director, run]);
  const done = useCallback(() => {
    if (run) {
      director.release(run);
      setRun(undefined);
    }
  }, [director, run]);
  useEffect(() => {
    if (!ready || blocked) done();
  }, [ready, blocked, done]);
  useEffect(() => {
    if (!ready || !player) return;
    const account = player.toLowerCase();
    const { PlayerScore, PlayerWithdrawMaterial } = network.components;
    const score =
      getComponentValue(
        PlayerScore,
        encodeEntity(PlayerScore.metadata.keySchema, { player }),
      )?.score ?? 0n;
    const totals = new Map<number, bigint>();
    // These are local RECS component lookups; they never query the chain.
    for (let materialType = 0; materialType <= 11; materialType++) {
      const key = encodeEntity(PlayerWithdrawMaterial.metadata.keySchema, {
        player,
        materialType,
      });
      totals.set(
        materialType,
        getComponentValue(PlayerWithdrawMaterial, key)?.amount ?? 0n,
      );
    }
    const chain = new ChainEvents(player, score, totals);
    const present = (event: Notice) => {
      const target = ui.getLocationOfPlanet(event.planet)?.coords;
      if (!target) return;
      const planet = ui.getPlanetWithId(event.planet);
      if (!planet) return;
      if (event.kind === "forge" || event.kind === "prospect") {
        if (
          planet.planetType !== PlanetType.RUINS ||
          planet.owner.toLowerCase() !== account
        )
          return;
      }
      if (
        event.kind === "score" &&
        planet.planetType !== PlanetType.TRADING_POST
      )
        return;
      start({
        ...event,
        target,
        radius: ui.getRadiusOfPlanetLevel(planet.planetLevel),
      });
    };
    const exchange = confirmedExchange.subscribe(
      ({ player, world, ...details }) => {
        if (
          player.toLowerCase() === account &&
          world.toLowerCase() === ui.getContractAddress().toLowerCase()
        )
          present({ kind: "score", ...details });
      },
    );
    const sub = network.storedBlockLogs$.subscribe({
      next: (block) => {
        try {
          chain.read(block).forEach(present);
        } catch (error) {
          console.warn("Could not read cinematic event", error);
        }
      },
      error: (error) => console.warn("Cinematic event stream stopped", error),
    });
    const landing = ui
      .getGameManager()
      .getGameObjects()
      .arrivalResolved$.subscribe(({ previous, arrival }) => {
        try {
          if (
            arrival.player === EMPTY_ADDRESS ||
            !(
              arrival.player.toLowerCase() === account ||
              previous.owner.toLowerCase() === account
            )
          )
            return;
          const friendly =
            arrival.player === previous.owner ||
            ui.inSameGuildAtTick(
              arrival.player,
              previous.owner,
              arrival.arrivalTick,
            );
          present({
            kind: friendly ? "support" : "attack",
            planet: arrival.toPlanet,
            energy: arrival.energyArriving,
          });
        } catch (error) {
          console.warn("Could not show arrival", error);
        }
      });
    return () => {
      exchange.unsubscribe();
      sub.unsubscribe();
      landing.unsubscribe();
    };
  }, [network, player, ready, ui, start]);
  return (
    <>
      <Settings
        historySetting={historySetting}
        audio={[
          {
            label: t("背景音乐"),
            on: music,
            toggle: toggleMusic,
            volume,
            change: setVolume,
          },
          {
            label: t("游戏音效"),
            on: effects,
            toggle: toggleEffects,
            volume: fxVolume,
            change: setFxVolume,
          },
        ]}
        disabled={disabled}
        change={(items) => save(items.join(",") || "none")}
        preview={(sample) => {
          if (effects && typeof AudioContext !== "undefined")
            void audioContext()
              .resume()
              .catch(() => {});
          start(sample);
        }}
        busy={!!run || !ready || blocked}
      />
      {run &&
        (run.shot.kind === "attack" || run.shot.kind === "support" ? (
          <FleetEffect
            volume={effects ? fxVolume / 10 : 0}
            run={run}
            done={done}
          />
        ) : (
          <Player
            volume={effects ? fxVolume / 10 : 0}
            run={run}
            skip={skip}
            done={done}
          />
        ))}
    </>
  );
}
