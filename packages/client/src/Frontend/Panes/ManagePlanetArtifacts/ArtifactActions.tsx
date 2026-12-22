import { OrderButton } from "@frontend/Components/OrderSpinner";
import { artifactActionKey } from "@backend/BrowserWallet/assetWalletActions";
import { localGame } from "@backend/BrowserWallet/tagai";
import {
  canDepositArtifact,
  canWithdrawArtifact,
  getRange,
  isLocatable,
} from "@df/gamelogic";
import {
  isUnconfirmedActivateArtifactTx,
  isUnconfirmedChargeArtifactTx,
  isUnconfirmedDepositArtifactTx,
  isUnconfirmedShutdownArtifactTx,
  isUnconfirmedWithdrawArtifactTx,
  locationIdToHexStr,
} from "@df/serde";
import type { Artifact, ArtifactId, LocationId } from "@df/types";
import {
  ArtifactGenre,
  ArtifactStatus,
  ArtifactType,
  PlanetFlagType,
  TooltipName,
} from "@df/types";
import NotificationManager from "@frontend/Game/NotificationManager";
import { t } from "@frontend/i18n/locale";
import { useComponentValue } from "@latticexyz/react";
import { singletonEntity } from "@latticexyz/store-sync/recs";
import { useMUD } from "@mud/MUDContext";
import { useCallback } from "react";
import type { Hex } from "viem";

import { submitArtifactAction } from "../../Components/artifactOrders";
import { Btn } from "../../Components/Btn";
import { Spacer } from "../../Components/CoreUI";
import { ArtifactRarityLabelAnim } from "../../Components/Labels/ArtifactLabels";
import { LoadingSpinner } from "../../Components/LoadingSpinner";
import { Sub } from "../../Components/Text";
import { formatDuration } from "../../Components/TimeUntil";
import {
  useAccount,
  useArtifact,
  usePlanet,
  useUIManager,
} from "../../Utils/AppHooks";
import { DropBombPane } from "../DropBombPane";
import type { TooltipTriggerProps } from "../Tooltip";
import { TooltipTrigger } from "../Tooltip";

export function ArtifactActions({
  artifactId,
  depositOn,
}: {
  artifactId: ArtifactId;
  depositOn?: LocationId;
}) {
  const uiManager = useUIManager();
  const account = useAccount(uiManager);
  const {
    network: { publicClient, worldAddress },
    components: { GameEnded },
  } = useMUD();
  const ended = useComponentValue(GameEnded, singletonEntity)?.ended;
  const useAgent = uiManager.getGameManager().getContractAPI().isBlsSeason();
  const chainId = publicClient.chain?.id;
  const artifactWrapper = useArtifact(uiManager, artifactId);
  const artifact = artifactWrapper.value;

  const depositPlanetWrapper = usePlanet(uiManager, depositOn);
  const onPlanetWrapper = usePlanet(uiManager, artifact?.onPlanetId);
  const depositPlanet = depositPlanetWrapper.value;
  const onPlanet = onPlanetWrapper.value;
  const artifactWithdrawalDisabled = uiManager.getArtifactWithdrawalDisabled();

  const depositLabel = localGame
    ? t("存入")
    : useAgent
      ? t("复制存入指令")
      : "Deposit";
  const withdrawLabel = localGame
    ? t("取出")
    : useAgent
      ? t("复制取回指令")
      : "Withdraw";

  // const currentBlockNumber = useEmitterValue(uiManager.getEthConnection().blockNumber$, undefined);
  // //active artifact
  // //myTodo: 2 min 1 artifact
  // const deltaTime = 2;
  // const maxAmount = currentBlockNumber
  //   ? Math.floor(
  //       ((currentBlockNumber - uiManager.contractConstants.GAME_START_BLOCK) * 2.0) /
  //         (60 * deltaTime)
  //     )
  //   : 0;
  // const activateArtifactAmountInContract = account
  //   ? uiManager.getPlayerActivateArtifactAmount(account)
  //   : 0;
  // const activateArtifactAmount = activateArtifactAmountInContract
  //   ? activateArtifactAmountInContract
  //   : 0;

  const withdraw = useCallback(
    (item: Artifact) => {
      onPlanet && uiManager.withdrawArtifact(onPlanet.locationId, item?.id);
    },
    [onPlanet, uiManager],
  );

  const deposit = useCallback(
    (item: Artifact) => {
      item &&
        depositPlanetWrapper.value &&
        uiManager.depositArtifact(
          depositPlanetWrapper.value.locationId,
          item?.id,
        );
    },
    [uiManager, depositPlanetWrapper.value],
  );

  const charge = useCallback(
    async (item: Artifact) => {
      if (onPlanet && isLocatable(onPlanet)) {
        let data: Hex = "0x";

        if (item.artifactType === ArtifactType.Bomb) {
          const targetPlanet = await uiManager.startLinkFrom(onPlanet, item);
          if (targetPlanet) {
            const targetPlanetId = targetPlanet?.locationId;
            const distance = uiManager.getDistCoords(
              onPlanet.location.coords,
              targetPlanet.location.coords,
            );
            if (distance >= getRange(onPlanet, 100) / 2) {
              NotificationManager.getInstance().txInitError(
                "df__chargeArtifact",
                "Target planet is too far away",
              );
              return;
            }
            data = locationIdToHexStr(targetPlanetId) as Hex;
          }
        }

        uiManager.chargeArtifact(onPlanet.locationId, item.id, data);
      }
    },
    [onPlanet, uiManager],
  );

  const activate = useCallback(
    async (item: Artifact) => {
      if (onPlanet && isLocatable(onPlanet)) {
        let targetPlanetId = undefined;

        if (item.artifactType === ArtifactType.Wormhole) {
          const targetPlanet = await uiManager.startLinkFrom(onPlanet, item);
          targetPlanetId = targetPlanet?.locationId;
        }

        uiManager.activateArtifact(
          onPlanet.locationId,
          item.id,
          targetPlanetId,
        );
      }
    },
    [onPlanet, uiManager],
  );

  const shutdown = useCallback(
    (item: Artifact) => {
      onPlanet && uiManager.shutdownArtifact(onPlanet.locationId, item.id);
    },
    [onPlanet, uiManager],
  );

  // const deactivate = useCallback(
  //   (artifact: Artifact) => {
  //     onPlanet &&
  //       uiManager.deactivateArtifact(
  //         onPlanet.locationId,
  //         artifact.id,
  //         artifact.linkTo,
  //       );
  //   },
  //   [onPlanet, uiManager],
  // );

  if (!artifact || (!onPlanet && !depositPlanet) || !account) {
    return null;
  }

  if (ended)
    return <span>{t("本局已结束，请在游戏信息的神器列表中取回。")}</span>;
  const actions: TooltipTriggerProps[] = [];

  const withdrawing = artifact.transactions?.hasTransaction(
    isUnconfirmedWithdrawArtifactTx,
  );
  const depositing = artifact.transactions?.hasTransaction(
    isUnconfirmedDepositArtifactTx,
  );
  const activating = artifact.transactions?.hasTransaction(
    isUnconfirmedActivateArtifactTx,
  );
  // const deactivating = artifact.transactions?.hasTransaction(
  //   // );
  const charging = artifact.transactions?.hasTransaction(
    isUnconfirmedChargeArtifactTx,
  );
  const shuttingDown = artifact.transactions?.hasTransaction(
    isUnconfirmedShutdownArtifactTx,
  );

  const canHandleDeposit =
    depositPlanetWrapper.value &&
    depositPlanetWrapper.value.planetLevel > artifact.rarity;
  const canHandleWithdraw =
    onPlanetWrapper.value &&
    onPlanetWrapper.value.planetLevel > artifact.rarity;

  // const wait = durationUntilArtifactAvailable(artifact);

  if (canDepositArtifact(account, artifact, depositPlanetWrapper.value)) {
    actions.unshift({
      name: TooltipName.DepositArtifact,
      extraContent: !canHandleDeposit && (
        <>
          . <ArtifactRarityLabelAnim rarity={artifact.rarity} />
          {` artifacts can only be deposited on level ${artifact.rarity + 1}+ spacetime rips`}
        </>
      ),
      children: (
        <OrderButton
          button={Btn}
          action={
            localGame ? artifactActionKey("deposit", artifact.id) : undefined
          }
          disabled={
            depositing ||
            !canHandleDeposit ||
            (useAgent && (!chainId || artifactWithdrawalDisabled))
          }
          onClick={(e) => {
            e.stopPropagation();
            if (localGame || useAgent) {
              if (chainId && depositPlanet)
                void submitArtifactAction(
                  "deposit",
                  chainId,
                  worldAddress,
                  account,
                  {
                    id: artifact.id,
                    planetId: depositPlanet.locationId,
                  },
                  t("神器存入指令已复制"),
                );
              return;
            }
            canHandleDeposit && deposit(artifact);
          }}
        >
          {depositing ? (
            <LoadingSpinner initialText={"Depositing..."} />
          ) : (
            depositLabel
          )}
        </OrderButton>
      ),
    });
  }

  if (!onPlanet) {
    return (
      <div>
        {actions.length > 0 && <Spacer height={4} />}
        {actions.map((a, i) => (
          <span key={i}>
            <TooltipTrigger {...a} />
            <Spacer width={4} />
          </span>
        ))}
      </div>
    );
  }

  if (
    canWithdrawArtifact(account, artifact, onPlanet, artifactWithdrawalDisabled)
  ) {
    actions.unshift({
      name: TooltipName.WithdrawArtifact,
      extraContent: !canHandleWithdraw && (
        <>
          . <ArtifactRarityLabelAnim rarity={artifact.rarity} />
          {` artifacts can only be withdrawn from level ${artifact.rarity + 1}+ spacetime rips`}
        </>
      ),
      children: (
        <OrderButton
          button={Btn}
          action={
            localGame ? artifactActionKey("withdraw", artifact.id) : undefined
          }
          disabled={withdrawing || !canHandleWithdraw || (useAgent && !chainId)}
          onClick={(e) => {
            e.stopPropagation();
            if (localGame || useAgent) {
              if (chainId)
                void submitArtifactAction(
                  "withdraw",
                  chainId,
                  worldAddress,
                  account,
                  {
                    id: artifact.id,
                    planetId: onPlanet.locationId,
                  },
                  t("神器取回指令已复制"),
                );
              return;
            }
            canHandleWithdraw && withdraw(artifact);
          }}
        >
          {withdrawing ? (
            <LoadingSpinner initialText={"Withdrawing..."} />
          ) : (
            withdrawLabel
          )}
        </OrderButton>
      ),
    });
  }

  const activateArtifactCooldownPassed = true; // uiManager.getNextActivateArtifactAvailableTimestamp() <= Date.now();

  // if (
  //   canActivateArtifact(artifact, onPlanet, otherArtifactsOnPlanet) &&
  //   ((artifact.artifactType !== ArtifactType.Avatar && maxAmount > activateArtifactAmount) ||
  //     artifact.artifactType === ArtifactType.Avatar)
  // )

  if (
    artifact.genre === undefined ||
    artifact.charge === undefined ||
    artifact.cooldown === undefined ||
    artifact.reqLevel === undefined ||
    artifact.reqPopulation === undefined ||
    artifact.reqSilver === undefined ||
    artifact.status === undefined ||
    artifact.durable === undefined ||
    artifact.reusable === undefined ||
    artifact.rarity === undefined ||
    artifact.chargeTick === undefined ||
    artifact.cooldownTick === undefined ||
    onPlanet.flags === undefined
  ) {
    return null;
  }

  const artifactGenreCheck =
    artifact.genre === ArtifactGenre.General ||
    (artifact.genre === ArtifactGenre.Productive &&
      (onPlanet.flags & (1n << BigInt(PlanetFlagType.PRODUCTIVE_ARTIFACT))) ===
        0n) ||
    (artifact.genre === ArtifactGenre.Offensive &&
      (onPlanet.flags & (1n << BigInt(PlanetFlagType.OFFENSIVE_ARTIFACT))) ===
        0n) ||
    (artifact.genre === ArtifactGenre.Defensive &&
      (onPlanet.flags & (1n << BigInt(PlanetFlagType.DEFENSIVE_ARTIFACT))) ===
        0n);

  const populationCheck = onPlanet.energy > artifact.reqPopulation;

  const silverCheck = onPlanet.silver >= artifact.reqSilver;

  const levelCheck =
    artifact.reqLevel === 0 ||
    (onPlanet.planetLevel >= (artifact.reqLevel & 0xff) &&
      onPlanet.planetLevel < (artifact.reqLevel & 0xff00) >> 8);

  const canCharge =
    artifact.status === ArtifactStatus.Default &&
    artifact.charge > 0 &&
    artifactGenreCheck &&
    levelCheck;

  const canActivate =
    (artifact.status === ArtifactStatus.Ready ||
      (artifact.status === ArtifactStatus.Default &&
        artifact.charge === 0 &&
        artifactGenreCheck)) &&
    populationCheck &&
    silverCheck &&
    levelCheck;

  const canShutdown =
    artifact.status >= ArtifactStatus.Charging &&
    artifact.status <= ArtifactStatus.Active;

  // console.log("populationCheck", populationCheck);
  // console.log("silverCheck", silverCheck);
  // console.log("levelCheck", levelCheck);
  // console.log("canCharge", canCharge);
  // console.log("canActivate", canActivate);
  // console.log("canShutdown", canShutdown);

  if (canCharge) {
    actions.unshift({
      name: TooltipName.ChargeArtifact,
      children: (
        <Btn
          disabled={charging}
          onClick={(e) => {
            e.stopPropagation();
            charge(artifact);
          }}
        >
          {charging ? <LoadingSpinner initialText={"Charging..."} /> : "Charge"}
        </Btn>
      ),
    });
  }

  if (canActivate) {
    actions.unshift({
      name: TooltipName.ActivateArtifact,
      extraContent:
        artifact.artifactType === ArtifactType.Bomb ? (
          <>
            {". "}
            You need{" "}
            {Math.floor(
              uiManager.getEnergyNeededForMove(
                onPlanet.locationId,
                uiManager.getPinkZoneByArtifactId(artifact.id)?.locationId ??
                  onPlanet.locationId,
                0,
                {
                  energyCapMultiplier: 100,
                  energyGroMultiplier: 100,
                  rangeMultiplier: 50,
                  speedMultiplier: 50,
                  defMultiplier: 100,
                },
              ),
            )}{" "}
            energy to launch this bomb.
          </>
        ) : undefined,
      children: (
        <Btn
          disabled={activating || !activateArtifactCooldownPassed}
          onClick={(e) => {
            e.stopPropagation();
            activate(artifact);
          }}
        >
          {activating ? (
            <LoadingSpinner initialText={"Activating..."} />
          ) : (
            "Activate"
          )}
        </Btn>
      ),
    });
  }

  if (
    artifact.status === ArtifactStatus.Charging ||
    artifact.status === ArtifactStatus.Cooldown
  ) {
    actions.unshift({
      name: TooltipName.Empty,
      extraContent: <>You must wait before proceeding to the next step</>,
      children: (
        <Sub>
          {formatDuration(
            uiManager.convertTickToMs(
              artifact.status === ArtifactStatus.Charging
                ? artifact.chargeTick + artifact.charge
                : artifact.cooldownTick + artifact.cooldown,
            ) - Date.now(),
          )}
        </Sub>
      ),
    });
  }

  if (canShutdown) {
    actions.unshift({
      name: TooltipName.ShutdownArtifact,
      children: (
        <Btn
          disabled={shuttingDown}
          onClick={(e) => {
            e.stopPropagation();
            shutdown(artifact);
          }}
        >
          {shuttingDown ? (
            <LoadingSpinner initialText={"Shutting down..."} />
          ) : (
            "Shutdown"
          )}
        </Btn>
      ),
    });
  }

  return (
    <div>
      {actions.length > 0 && <Spacer height={4} />}
      {actions.map((a, i) => (
        <span key={i}>
          <TooltipTrigger {...a} />
          <Spacer width={4} />
        </span>
      ))}

      {onPlanet &&
        artifact.artifactType === ArtifactType.ShipPink &&
        artifact.controller === account && (
          <div>
            <br />
            <div> Drop Bomb </div>
            <DropBombPane initialPlanetId={onPlanet.locationId} />
          </div>
        )}
    </div>
  );
}
