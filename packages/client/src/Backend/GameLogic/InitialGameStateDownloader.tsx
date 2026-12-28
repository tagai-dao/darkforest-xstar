import { locationIdFromHexStr } from "@df/serde";
import type {
  Artifact,
  ArtifactId,
  LocationId,
  Planet,
  Player,
  QueuedArrival,
  RevealedCoords,
  VoyageId,
} from "@df/types";
import React from "react";

import type { ContractConstants } from "../../_types/darkforest/api/ContractsAPITypes";
import type { LoadingBarHandle } from "../../Frontend/Components/TextLoadingBar";
import type { TerminalHandle } from "../../Frontend/Views/Terminal";
import type { WatchChunkStore } from "../Save/FileChunkSource";
import type { ContractsAPI } from "./ContractsAPI";

export interface InitialGameState {
  contractConstants: ContractConstants;
  players: Map<string, Player>;
  worldRadius: number;
  allTouchedPlanetIds: LocationId[];
  allRevealedCoords: RevealedCoords[];
  pendingMoves: QueuedArrival[];
  touchedAndLocatedPlanets: Map<LocationId, Planet>;
  artifacts: Map<ArtifactId, Artifact>;
  loadedPlanets: LocationId[];
  revealedCoordsMap: Map<LocationId, RevealedCoords>;
  planetVoyageIdMap: Map<LocationId, VoyageId[]>;
  arrivals: Map<VoyageId, QueuedArrival>;
  paused: boolean;
}

export class InitialGameStateDownloader {
  private terminal: TerminalHandle;

  public constructor(terminal: TerminalHandle) {
    this.terminal = terminal;
  }

  private makeProgressListener(prettyEntityName: string) {
    const ref = React.createRef<LoadingBarHandle>();
    this.terminal.printLoadingBar(prettyEntityName, ref);
    this.terminal.newline();

    return (percent: number) => {
      ref.current?.setFractionCompleted(percent);
    };
  }

  async download(
    contractsAPI: ContractsAPI,
    persistentChunkStore: WatchChunkStore,
  ): Promise<InitialGameState> {
    this.terminal.newline();

    const planetIdsLoadingBar = this.makeProgressListener("Planet IDs");
    const playersLoadingBar = this.makeProgressListener("Players");
    const revealedPlanetsCoordsLoadingBar = this.makeProgressListener(
      "Revealed Planet Coordinates",
    );

    const pendingMovesLoadingBar = this.makeProgressListener("Pending Moves");
    const planetsLoadingBar = this.makeProgressListener("Planets");
    const artifactsLoadingBar = this.makeProgressListener("Artifacts");

    const contractConstants = contractsAPI.getConstants();
    const worldRadius = contractsAPI.getWorldRadius();

    const players = await contractsAPI.getPlayers(playersLoadingBar);

    const arrivals: Map<VoyageId, QueuedArrival> = new Map();
    const planetVoyageIdMap: Map<LocationId, VoyageId[]> = new Map();

    const minedChunks = Array.from(await persistentChunkStore.allChunks());
    const minedPlanetIds = new Set(
      minedChunks.flatMap((c) => c.planetLocations).map((l) => l.hash),
    );

    const loadedTouchedPlanetIds =
      await contractsAPI.getTouchedPlanetIds(planetIdsLoadingBar);

    const loadedRevealedCoords = contractsAPI.getRevealedPlanetsCoords(
      revealedPlanetsCoordsLoadingBar,
    );

    const allTouchedPlanetIds = loadedTouchedPlanetIds;

    const allRevealedCoords = loadedRevealedCoords;

    const revealedCoordsMap = new Map<LocationId, RevealedCoords>();

    for (const revealedCoords of allRevealedCoords) {
      revealedCoordsMap.set(revealedCoords.hash, revealedCoords);
    }

    let planetsToLoad = allTouchedPlanetIds.filter(
      (id) => minedPlanetIds.has(id) || revealedCoordsMap.has(id),
    );

    const pendingMoves = contractsAPI.getAllArrivals(
      planetsToLoad,
      pendingMovesLoadingBar,
    );

    // add origin points of voyages to known planets, because we need to know origin owner to render
    // the shrinking / incoming circle
    for (const arrival of pendingMoves) {
      planetsToLoad.push(arrival.fromPlanet);
    }

    planetsToLoad = [...new Set(planetsToLoad)].map((id) =>
      locationIdFromHexStr(id),
    );

    const touchedAndLocatedPlanets = contractsAPI.bulkGetPlanets(
      planetsToLoad,
      planetsLoadingBar,
    );

    touchedAndLocatedPlanets.forEach((_planet, locId) => {
      if (touchedAndLocatedPlanets.has(locId)) {
        planetVoyageIdMap.set(locId, []);
      }
    });

    for (const arrival of pendingMoves) {
      const voyageIds = planetVoyageIdMap.get(arrival.toPlanet);
      if (voyageIds) {
        voyageIds.push(arrival.eventId);
        planetVoyageIdMap.set(arrival.toPlanet, voyageIds);
      }
      arrivals.set(arrival.eventId, arrival);
    }

    const artifactIds = await contractsAPI.getTouchedArtifactIds();
    const artifacts = await contractsAPI.bulkGetArtifacts(
      artifactIds,
      artifactsLoadingBar,
    );

    const paused = contractsAPI.getIsPaused();

    const initialState: InitialGameState = {
      contractConstants: contractConstants,
      players: players,
      worldRadius: await worldRadius,
      allTouchedPlanetIds,
      allRevealedCoords,
      pendingMoves,
      touchedAndLocatedPlanets,
      artifacts,
      loadedPlanets: planetsToLoad,
      revealedCoordsMap,
      planetVoyageIdMap,
      arrivals,
      paused: paused,
    };

    return initialState;
  }
}
