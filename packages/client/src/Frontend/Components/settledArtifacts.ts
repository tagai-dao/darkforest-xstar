import {
  type ArtifactPosition,
  readFinalArtifactOwners,
} from "@backend/GameLogic/artifactReads";
import { MoveUtils } from "@backend/GameLogic/MoveUtils";
import { locationIdFromHexStr } from "@df/serde";
import { getComponentValue, Has, runQuery } from "@latticexyz/recs";
import { decodeEntity, encodeEntity } from "@latticexyz/store-sync/recs";
import type { ClientComponents } from "@mud/createClientComponents";
import type { Address, PublicClient } from "viem";

// Include destinations of the player's fleets. The final owner may change
// when the World settles arrivals up to the frozen tick.
export function settlementPositions(
  components: ClientComponents,
  player: Address,
) {
  const { ArtifactOwner, ArtifactExit, PlanetOwner, PendingMove } = components;
  const wallet = player.toLowerCase();
  const planets = new Set<bigint>();
  const candidates: ArtifactPosition[] = [];
  for (const entity of runQuery([Has(PlanetOwner)])) {
    if (getComponentValue(PlanetOwner, entity)?.value.toLowerCase() === wallet)
      planets.add(BigInt(entity));
  }

  const moves = new MoveUtils({ components });
  for (const entity of runQuery([Has(PendingMove)])) {
    if (!getComponentValue(PendingMove, entity)?.number) continue;
    const { to } = decodeEntity(PendingMove.metadata.keySchema, entity);
    const planetHash = BigInt(to);
    const flights = moves.getArrivalsForPlanet(locationIdFromHexStr(to));
    if (flights.some((flight) => flight.player.toLowerCase() === wallet))
      planets.add(planetHash);
    if (!planets.has(planetHash)) continue;
    for (const { artifactId } of flights)
      if (artifactId)
        candidates.push({ planetHash, artifactId: BigInt("0x" + artifactId) });
  }
  for (const entity of runQuery([Has(ArtifactOwner)])) {
    const record = getComponentValue(ArtifactOwner, entity);
    if (record && planets.has(BigInt(record.planet))) {
      const { artifact } = decodeEntity(
        ArtifactOwner.metadata.keySchema,
        entity,
      );
      candidates.push({
        planetHash: BigInt(record.planet),
        artifactId: BigInt(artifact),
      });
    }
  }
  const unique = new Map<string, ArtifactPosition>();
  for (const position of candidates) {
    const { planetHash, artifactId } = position;
    const exit = encodeEntity(ArtifactExit.metadata.keySchema, {
      artifact: Number(artifactId),
    });
    if (!getComponentValue(ArtifactExit, exit))
      unique.set(planetHash + ":" + artifactId, position);
  }
  return [...unique.values()];
}

export async function claimableArtifacts(
  client: PublicClient,
  world: Address,
  player: Address,
  positions: ArtifactPosition[],
) {
  const owners = await readFinalArtifactOwners(client, world, positions);
  return positions.filter(
    (_, i) => owners[i].toLowerCase() === player.toLowerCase(),
  );
}
