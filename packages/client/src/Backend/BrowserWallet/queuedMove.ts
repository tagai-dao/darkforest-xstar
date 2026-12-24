import { isUnconfirmedMoveTx, locationIdFromDecStr } from "@df/serde";
import type { ArtifactId, LocationId, Planet } from "@df/types";
import { PlanetType } from "@df/types";
import { t } from "@frontend/i18n/locale";

import type { GameUIManager } from "../GameLogic/GameUIManager";
import { formatMoveOrder } from "../GameLogic/moveOrder";

/** 入队时记下的出航意图。数量在真正执行时按当时库存重算。 */
export type MoveIntent = {
  fromId: LocationId;
  toId: LocationId;
  energyPercent: number;
  silverPercent: number;
  materials: { materialId: number; percent: number }[];
  artifactId?: ArtifactId;
  abandoning: boolean;
  sendingShip: boolean;
};

export function departureForces(
  energy: number,
  percent: number,
  sendingShip: boolean,
) {
  if (sendingShip) return 0;
  let forces = Math.floor((energy * Math.min(percent, 98)) / 100);
  if (forces >= energy) forces = energy - 1;
  return forces;
}

export function departureSilver(
  silver: number,
  percent: number,
  abandoning: boolean,
  silverMineBelowCap: boolean,
) {
  if (abandoning) return 0;
  const clipped = silverMineBelowCap && percent > 98 ? 98 : percent;
  return Math.floor((silver * clipped) / 100);
}

function availableEnergy(planet: Planet) {
  let energy = planet.energy;
  for (const move of planet.transactions?.getTransactions(
    isUnconfirmedMoveTx,
  ) ?? []) {
    energy -= move.intent.forces;
  }
  return energy;
}

export function captureMoveIntent(
  ui: GameUIManager,
  fromHash: string,
  toHash: string,
): MoveIntent | undefined {
  if (typeof ui.getForcesSending !== "function") return;
  const fromId = locationIdFromDecStr(fromHash);
  const toId = locationIdFromDecStr(toHash);
  const planet = ui.getPlanetWithId(fromId);
  const materials =
    planet?.materials
      ?.filter((material) => material)
      .map((material) => ({
        materialId: Number(material.materialId),
        percent: ui.getMaterialSending(fromId, material.materialId),
      }))
      .filter((material) => material.percent > 0) ?? [];
  return {
    fromId,
    toId,
    energyPercent: ui.getForcesSending(fromId),
    silverPercent: ui.getSilverSending(fromId),
    materials,
    artifactId: ui.getArtifactSending(fromId)?.id,
    abandoning: ui.isAbandoning(),
    sendingShip: ui.isSendingShip(fromId),
  };
}

/** 用当前星球库存和入队时的百分比重建出航单。 */
export function rebuildQueuedMove(ui: GameUIManager, intent: MoveIntent) {
  const from = ui.getPlanetWithId(intent.fromId);
  const to = ui.getPlanetWithId(intent.toId);
  const fromLocation = ui.getLocationOfPlanet(intent.fromId);
  const toLocation = ui.getLocationOfPlanet(intent.toId);
  if (!from || !to || !fromLocation || !toLocation)
    throw Error(t("操作参数已变化，请重新发起操作。"));
  if (!ui.canLaunchFrom(from) && !intent.sendingShip)
    throw Error(t("操作参数已变化，请重新发起操作。"));

  const energy = availableEnergy(from);
  const forces = departureForces(
    energy,
    intent.energyPercent,
    intent.sendingShip,
  );
  if (!intent.sendingShip && forces < 1) throw Error(t("出发星球能量不足"));

  const artifact = intent.artifactId
    ? ui.getArtifactSending(intent.fromId)
    : undefined;
  if (intent.artifactId && artifact?.id !== intent.artifactId)
    throw Error(t("操作参数已变化，请重新发起操作。"));

  const hashConfig = ui.getHashConfig();
  return formatMoveOrder({
    bls: hashConfig.bls,
    fromId: intent.fromId,
    toId: intent.toId,
    fromX: fromLocation.coords.x,
    fromY: fromLocation.coords.y,
    toX: toLocation.coords.x,
    toY: toLocation.coords.y,
    worldRadius: ui.getWorldRadius(),
    forces,
    silver: departureSilver(
      from.silver,
      intent.silverPercent,
      intent.abandoning,
      from.planetType === PlanetType.SILVER_MINE &&
        from.silver < from.silverCap,
    ),
    artifactId: artifact?.id,
    abandoning: intent.abandoning,
    materials: intent.materials.map(({ materialId, percent }) => {
      const held = from.materials?.find(
        (material) => Number(material?.materialId) === materialId,
      );
      return {
        materialId,
        materialAmount: Math.floor(
          ((held?.materialAmount ?? 0) * percent) / 100,
        ),
      };
    }),
    planetHashKey: hashConfig.planetHashKey,
    spaceTypeKey: hashConfig.spaceTypeKey,
    scale: hashConfig.perlinLengthScale,
    mirrorX: hashConfig.perlinMirrorX,
    mirrorY: hashConfig.perlinMirrorY,
    entryFeeWei: ui.getGameManager().getTransactionFee(),
  });
}
