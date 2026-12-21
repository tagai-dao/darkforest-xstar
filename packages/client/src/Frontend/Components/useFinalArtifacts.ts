import { readFinalArtifactOwners } from "@backend/GameLogic/artifactReads";
import { locationIdFromHexStr } from "@df/serde";
import { t } from "@frontend/i18n/locale";
import { useEntityQuery } from "@latticexyz/react";
import { getComponentValue, Has, runQuery } from "@latticexyz/recs";
import { decodeEntity } from "@latticexyz/store-sync/recs";
import { useMUD } from "@mud/MUDContext";
import { useEffect, useMemo, useState } from "react";
import type { Address } from "viem";

import { useUIManager } from "../Utils/AppHooks";
import {
  type FinalArtifactLine,
  positionOf,
  settledRows,
} from "./artifactOrders";
import {
  type OwnedArtifactLine,
  ownedArtifactName,
  ownedArtifactRarity,
} from "./ownedArtifacts";

// Reconstruct candidates from local MUD records. A move row may survive a recall;
// only the active destination queue and the World settlement view are authoritative.
export function useFinalArtifacts(
  ended: boolean,
  artifacts: OwnedArtifactLine[],
  account?: Address,
) {
  const manager = useUIManager();
  const {
    components: { ArtifactExit, Move },
    network: { publicClient, worldAddress },
  } = useMUD();
  const exits = useEntityQuery([Has(ArtifactExit)]);
  const [retry, reload] = useState(0);
  const [snapshot, setSnapshot] = useState<{
    identity: object;
    rows: FinalArtifactLine[];
    failed?: boolean;
  }>();
  const identity = useMemo(
    () => ({
      ended,
      account,
      artifacts,
      worldAddress,
      client: publicClient.uid,
      exits: exits.length,
      retry,
    }),
    [
      ended,
      account,
      artifacts,
      worldAddress,
      publicClient.uid,
      exits.length,
      retry,
    ],
  );
  useEffect(() => {
    if (!ended || !account) return;
    let stopped = false;
    async function check(wallet: Address) {
      const game = manager.getGameManager();
      const map = new Map(artifacts.map((row) => [row.id, row]));
      const owned = new Set(
        game
          .getAllOwnedPlanets()
          .filter((p) => p.owner.toLowerCase() === wallet.toLowerCase())
          .map((p) => p.locationId),
      );
      const targets = new Set<string>();
      for (const entity of runQuery([Has(Move)])) {
        const move = getComponentValue(Move, entity);
        if (!move?.artifact) continue;
        const { to } = decodeEntity(Move.metadata.keySchema, entity);
        const dest = locationIdFromHexStr(to);
        if (
          move.captain.toLowerCase() === wallet.toLowerCase() ||
          owned.has(dest)
        )
          targets.add(dest);
      }
      const api = game.getContractAPI();
      for (const dest of targets) {
        for (const flight of api.getArrivalsForPlanet(
          locationIdFromHexStr(dest),
        )) {
          const id = flight.artifactId;
          if (
            !id ||
            (!owned.has(flight.toPlanet) &&
              flight.player.toLowerCase() !== wallet.toLowerCase())
          )
            continue;
          const art = game.getArtifactWithId(id);
          map.set(id, {
            id,
            name: art
              ? ownedArtifactName(art.artifactIndex, art.artifactType)
              : t("神器"),
            rarity: art ? ownedArtifactRarity(art.rarity) : "",
            planetId: flight.toPlanet,
            place: t("舰队目的地"),
          });
        }
      }
      // Settlement preserves the board, even after the token has left the World.
      // Do not present a withdrawn item as a fresh claim when reopening the save.
      for (const entity of exits) {
        const exit = getComponentValue(ArtifactExit, entity);
        if (!exit) continue;
        const { artifact } = decodeEntity(
          ArtifactExit.metadata.keySchema,
          entity,
        );
        const id = BigInt(artifact).toString(16).padStart(64, "0");
        const row = map.get(id);
        if (!row?.planetId) continue;
        if (exit.recipient.toLowerCase() === wallet.toLowerCase()) {
          map.set(id, { ...row, planetId: undefined, place: t("已取回") });
        } else map.delete(id);
      }
      const rows = Array.from(map.values());
      const owners = await readFinalArtifactOwners(
        publicClient,
        worldAddress as Address,
        rows.filter((row) => row.planetId).map(positionOf),
      );
      if (!stopped)
        setSnapshot({ identity, rows: settledRows(rows, owners, wallet) });
    }
    void check(account).catch(() => {
      if (!stopped) setSnapshot({ identity, rows: [], failed: true });
    });
    return () => {
      stopped = true;
    };
  }, [
    identity,
    account,
    artifacts,
    ended,
    manager,
    ArtifactExit,
    exits,
    Move,
    publicClient,
    worldAddress,
  ]);
  const current = snapshot?.identity === identity ? snapshot : undefined;
  return {
    rows: ended ? (current?.rows ?? []) : (artifacts as FinalArtifactLine[]),
    checking: ended && !!account && !current,
    failed: current?.failed,
    retry: () => reload((key) => key + 1),
  };
}
