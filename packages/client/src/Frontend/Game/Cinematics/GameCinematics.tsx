import { OPEN_SECONDS } from "../../../Shared/renderer/Entities/WormholeOpening";
import { confirmedExchange } from "@backend/BrowserWallet/exchange";
import {
  audioContext,
  playExplosion,
  setExplosionVolume,
} from "@backend/GameLogic/effectSound";
import { artifactIdFromDecStr, locationIdFromHexStr } from "@df/serde";
import { BOMB_DESTROY_WINDOW } from "../../Utils/bombPlan";
import { EMPTY_ADDRESS } from "@df/constants";
import { PlanetType, Setting } from "@df/types";
import { t } from "@frontend/i18n/locale";
import { getComponentValue } from "@latticexyz/recs";
import { decodeEntity, encodeEntity } from "@latticexyz/store-sync/recs";
import { useMUD } from "@mud/MUDContext";
import { useCallback, useEffect, useRef, useState } from "react";

import { useUIManager } from "../../Utils/AppHooks";
import {
  useBooleanSetting,
  useNumberSetting,
  useSetting,
} from "../../Utils/SettingsHooks";
import Viewport from "../Viewport";
import { attackKills } from "./attack";
import { CannonCamera } from "./cannonCamera";
import { ChainEvents } from "./chainEvents";
import {
  Director,
  onMap,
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
  // Only sequence the visual effects. Simulation and settlement stay live.
  const [cannonCamera] = useState(() => new CannonCamera());
  const [muzzle, setMuzzle] = useState<Playback>();
  const finishMuzzle = useCallback(() => {
    setMuzzle(undefined);
    cannonCamera.finish();
  }, [cannonCamera]);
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
  useEffect(() => {
    setExplosionVolume(effects ? fxVolume / 10 : 0);
  }, [effects, fxVolume]);
  useEffect(() => () => setExplosionVolume(0), []);
  const [off, save] = useSetting(ui, Setting.DisabledAnimations);
  const disabled = kinds.filter((k) => off.split(",").includes(k));
  const preferences = useRef({ disabled, blocked });
  preferences.current = { disabled, blocked };
  const player = ui.getAccount() as `0x${string}` | undefined;
  const start = useCallback(
    (shot: Shot) => {
      const view = Viewport.instance;
      const fleet = onMap(shot.kind);
      const available =
        !document.hidden &&
        !preferences.current.blocked &&
        (fleet ? !!view : !view?.isPanning && !view?.mousedownCoords);
      if (shot.kind === "cannonFire" && !shot.preview) {
        if (!available || preferences.current.disabled.includes(shot.kind))
          return;
        const active = director.current;
        if (
          active?.shot.kind === "cannonArm" ||
          active?.shot.kind === "cannonCharge"
        ) {
          director.release(active);
          setRun(undefined);
        }
        setMuzzle({ shot, time: 0, closing: false });
        return true;
      }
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
    if (!ready || blocked) {
      cannonCamera.clear();
      done();
      finishMuzzle();
    }
  }, [ready, blocked, done, finishMuzzle, cannonCamera]);
  useEffect(() => {
    if (run?.shot.kind !== "wormhole") return;
    const stop = ui.getRenderer()?.linkRenderManager.previewWormhole?.();
    const timer = window.setTimeout(done, OPEN_SECONDS * 1000);
    return () => {
      clearTimeout(timer);
      stop?.();
    };
  }, [run, done, ui]);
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
    const arrivals = new Set<number>();
    const present = (event: Notice) => {
      if (event.kind === "bombDestroy") ui.onPlanetDestroyed(event.planet);
      const target = ui.getLocationOfPlanet(event.planet)?.coords;
      if (!target) return;
      const planet = ui.getPlanetWithId(event.planet);
      if (!planet) return;
      if (
        (event.kind === "bloom" ||
          event.kind === "cannonCharge" ||
          event.kind === "cannonArm") &&
        planet.owner.toLowerCase() !== account
      )
        return;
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
      if (event.kind === "bombCharge" || event.kind === "bombLaunch") {
        const flight = ui.getBombFlight(artifactIdFromDecStr(String(event.id)));
        const destination = flight.target;
        const coords =
          destination && ui.getLocationOfPlanet(destination)?.coords;
        if (coords)
          event = {
            ...event,
            destination: coords,
            heading: Math.atan2(target.y - coords.y, coords.x - target.x),
          };
        if (
          event.kind === "bombLaunch" &&
          destination &&
          flight.arrivalTick > 0
        ) {
          const check = () => {
            const left = flight.arrivalTick - ui.getCurrentTick();
            if (left > 0) {
              const timer = window.setTimeout(
                () => {
                  arrivals.delete(timer);
                  check();
                },
                Math.min(
                  1000,
                  Math.max(
                    60,
                    (1000 * left) / Math.max(1, ui.getCurrentTickerRate()),
                  ),
                ),
              );
              arrivals.add(timer);
            } else if (left > -BOMB_DESTROY_WINDOW) {
              present({ kind: "bombArrival", planet: destination });
            }
          };
          const timer = window.setTimeout(() => {
            arrivals.delete(timer);
            check();
          }, 320);
          arrivals.add(timer);
        }
      }
      return start({
        ...event,
        target,
        radius: ui.getRadiusOfPlanetLevel(planet.planetLevel),
      });
    };
    // Seed armed planets from the local MUD snapshot when entering mid-round.
    const cannons = network.localVoyages.cannons;
    const { PlanetEffects } = network.components;
    for (const entity of PlanetEffects.entities()) {
      const effect = getComponentValue(PlanetEffects, entity);
      if (!effect) continue;
      const { id } = decodeEntity(PlanetEffects.metadata.keySchema, entity);
      cannons.seed(locationIdFromHexStr(id), effect.num, effect.effects);
    }
    const shots = cannons.fired.subscribe((flight) => {
      if (flight.player.toLowerCase() !== account) return;
      if (
        !preferences.current.disabled.includes("cannonFire") &&
        !document.hidden &&
        !preferences.current.blocked
      ) {
        cannons.wake = {
          from: flight.fromPlanet,
          to: flight.toPlanet,
          arrivalTick: flight.arrivalTick,
          started: Date.now(),
        };
      }
      const a = ui.getLocationOfPlanet(flight.fromPlanet)?.coords;
      const b = ui.getLocationOfPlanet(flight.toPlanet)?.coords;
      if (
        present({
          kind: "cannonFire",
          planet: flight.fromPlanet,
          destination: b,
          heading: a && b ? Math.atan2(a.y - b.y, b.x - a.x) : undefined,
        })
      )
        cannonCamera.begin(flight);
    });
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
            arrival.player.toLowerCase() === previous.owner.toLowerCase() ||
            ui.inSameGuildAtTick(
              arrival.player,
              previous.owner,
              arrival.arrivalTick,
            );
          const impact: Notice = {
            ...(friendly
              ? { kind: "support" as const }
              : {
                  kind: "attack" as const,
                  kills: attackKills(
                    account,
                    arrival.player,
                    previous.owner,
                    friendly,
                    arrival.energyArriving,
                    previous.energy,
                    previous.defense,
                  ),
                }),
            planet: arrival.toPlanet,
            energy: arrival.energyArriving,
          };
          if (!cannonCamera.defer(arrival, () => present(impact)))
            present(impact);
        } catch (error) {
          console.warn("Could not show arrival", error);
        }
      });
    return () => {
      for (const timer of arrivals) window.clearTimeout(timer);
      cannonCamera.clear();
      shots.unsubscribe();
      exchange.unsubscribe();
      sub.unsubscribe();
      landing.unsubscribe();
    };
  }, [network, player, ready, ui, start, cannonCamera]);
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
          if (sample.kind === "bombDestroy" && effects)
            playExplosion(fxVolume / 10);
          start(sample);
        }}
        busy={!!run || !!muzzle || !ready || blocked}
      />
      {muzzle && (
        <FleetEffect
          volume={effects ? fxVolume / 10 : 0}
          run={muzzle}
          done={finishMuzzle}
        />
      )}
      {run &&
        run.shot.kind !== "wormhole" &&
        (onMap(run.shot.kind) ? (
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
