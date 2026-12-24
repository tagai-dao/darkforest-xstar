import { locationIdToDecStr } from "@df/serde";
import type { LocationId, Planet } from "@df/types";
import { PlanetType } from "@df/types";
import { describe, expect, it } from "vitest";

import type { GameUIManager } from "../GameLogic/GameUIManager";
import {
  captureMoveIntent,
  departureForces,
  rebuildQueuedMove,
} from "./queuedMove";

const FROM =
  "000000000000000000000000000000000000000000000000000000000000000a" as LocationId;
const TO =
  "000000000000000000000000000000000000000000000000000000000000000b" as LocationId;

function planet(energy: number, silver = 40): Planet {
  return {
    energy,
    silver,
    silverCap: 100,
    planetType: PlanetType.PLANET,
    materials: [],
  } as Planet;
}

function ui(energy: number, percent = 50): GameUIManager {
  const from = planet(energy);
  return {
    getForcesSending: () => percent,
    getSilverSending: () => 0,
    getMaterialSending: () => 0,
    getArtifactSending: () => undefined,
    isAbandoning: () => false,
    isSendingShip: () => false,
    getPlanetWithId: (id: LocationId) => (id === FROM ? from : planet(10)),
    getLocationOfPlanet: (id: LocationId) => ({
      coords: id === FROM ? { x: 3, y: -4 } : { x: 6, y: -8 },
    }),
    canLaunchFrom: () => true,
    getHashConfig: () => ({
      bls: false,
      planetHashKey: 1,
      spaceTypeKey: 1,
      perlinLengthScale: 1,
      perlinMirrorX: false,
      perlinMirrorY: false,
    }),
    getWorldRadius: () => 100000,
    getGameManager: () => ({ getTransactionFee: () => 0n }),
  } as unknown as GameUIManager;
}

describe("queued move", () => {
  it("skips intent capture when the page mock cannot read send percents", () => {
    expect(captureMoveIntent({} as GameUIManager, "11", "22")).toBeUndefined();
  });

  it("recomputes the second departure from the remaining energy", () => {
    expect(departureForces(100, 50, false)).toBe(50);
    const first = JSON.parse(
      rebuildQueuedMove(ui(100), {
        fromId: FROM,
        toId: TO,
        energyPercent: 50,
        silverPercent: 0,
        materials: [],
        abandoning: false,
        sendingShip: false,
      }).split("\n")[1],
    );
    const second = JSON.parse(
      rebuildQueuedMove(ui(50), {
        fromId: FROM,
        toId: TO,
        energyPercent: 50,
        silverPercent: 0,
        materials: [],
        abandoning: false,
        sendingShip: false,
      }).split("\n")[1],
    );
    expect(first.fromHash).toBe(locationIdToDecStr(FROM));
    expect(first.population).toBe("50000");
    expect(second.population).toBe("25000");
  });
});
