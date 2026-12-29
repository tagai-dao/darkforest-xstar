import { submitBrowserOrder } from "@backend/BrowserWallet/orders";
import type { Artifact, LocatablePlanet } from "@df/types";
import { t } from "@frontend/i18n/locale";

import type { GameUIManager } from "../../Backend/GameLogic/GameUIManager";
import { formatUseArtifactOrder } from "../../Backend/GameLogic/moveOrder";
import type { ArtifactUseChoice } from "./ownedArtifacts";

export function copyArtifactOrder(input: {
  uiManager: GameUIManager;
  planet: LocatablePlanet;
  artifact: Artifact;
  choice: ArtifactUseChoice;
  subject?: LocatablePlanet;
}): void {
  const { uiManager, planet, artifact, choice, subject } = input;
  if (choice.action === "land" && !subject) return;
  const hashConfig = uiManager.getHashConfig();
  const text = formatUseArtifactOrder({
    bls: hashConfig.bls,
    action: choice.action,
    planetId: planet.locationId,
    artifactId: artifact.id,
    dataKind: choice.dataKind,
    target: subject
      ? {
          id: subject.locationId,
          x: subject.location.coords.x,
          y: subject.location.coords.y,
        }
      : undefined,
    planetHashKey: hashConfig.planetHashKey,
    spaceTypeKey: hashConfig.spaceTypeKey,
    scale: hashConfig.perlinLengthScale,
    mirrorX: hashConfig.perlinMirrorX,
    mirrorY: hashConfig.perlinMirrorY,
    entryFeeWei: uiManager.getGameManager().getTransactionFee(),
  });
  submitBrowserOrder(
    uiManager,
    text,
    `artifact:${artifact.id}:${choice.action}`,
  );
}

/** 复制按钮禁用时的原因，按优先级返回：先登记垃圾配额 > 等级不符 > 没选目标 */
export function copyDisabledReason(
  junkOk: boolean,
  levelOk: boolean,
  missingTarget: boolean,
): string | undefined {
  if (!junkOk) return t("先登记垃圾配额");
  if (!levelOk) return t("这颗星球的等级不能用它");
  if (missingTarget) return t("先选一颗目标星球");
  return undefined;
}
