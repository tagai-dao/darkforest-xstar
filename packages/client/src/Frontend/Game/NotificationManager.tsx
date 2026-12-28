import { t } from "@frontend/i18n/locale";
import { biomeName, isLocatable } from "@df/gamelogic";
import type {
  Artifact,
  Chunk,
  ContractMethodName,
  EthTxStatus,
  LocatablePlanet,
  Planet,
  TxIntent,
} from "@df/types";
import { Biome } from "@df/types";
import EventEmitter from "events";
import React from "react";

import { getRandomActionId } from "../../Backend/Utils/Utils";
import {
  ArtifactFound,
  ArtifactProspected,
  FoundCorrupted,
  FoundDeadSpace,
  FoundDeepSpace,
  FoundDesert,
  FoundForest,
  FoundGrassland,
  FoundIce,
  FoundLava,
  FoundOcean,
  FoundPirates,
  FoundRuins,
  FoundSilver,
  FoundSpace,
  FoundSwamp,
  FoundTradingPost,
  FoundTundra,
  FoundWasteland,
  Generic,
  PlanetAttacked,
  PlanetConquered,
  PlanetLost,
  Quasar,
  TxDeclined,
} from "../Components/Icons";
import {
  ArtifactBiomeText,
  ArtifactRarityLabelAnim,
  ArtifactTypeText,
} from "../Components/Labels/ArtifactLabels";
import {
  ArtifactNameLink,
  CenterChunkLink,
  FAQ04Link,
  PlanetNameLink,
} from "../Components/Text";

export const enum NotificationType {
  Tx,
  CanUpgrade,
  BalanceEmpty,
  WelcomePlayer,
  FoundSpace,
  FoundDeepSpace,
  FoundDeadSpace,
  FoundPirates,
  FoundSilver,
  FoundSilverBank,
  FoundTradingPost,
  FoundComet,
  FoundFoundry,
  FoundBiome,
  FoundBiomeOcean,
  FoundBiomeForest,
  FoundBiomeGrassland,
  FoundBiomeTundra,
  FoundBiomeSwamp,
  FoundBiomeDesert,
  FoundBiomeIce,
  FoundBiomeWasteland,
  FoundBiomeLava,
  FoundBiomeCorrupted,
  PlanetLost,
  PlanetWon,
  PlanetAttacked,
  PlanetSupportedByGuild,
  ArtifactProspected,
  ArtifactFound,
  ReceivedPlanet,
  Generic,
  TxInitError,
  GuildInvitation,
}

const BiomeNotificationMap = {
  [Biome.OCEAN]: NotificationType.FoundBiomeOcean,
  [Biome.FOREST]: NotificationType.FoundBiomeForest,
  [Biome.GRASSLAND]: NotificationType.FoundBiomeGrassland,
  [Biome.TUNDRA]: NotificationType.FoundBiomeTundra,
  [Biome.SWAMP]: NotificationType.FoundBiomeSwamp,
  [Biome.DESERT]: NotificationType.FoundBiomeDesert,
  [Biome.ICE]: NotificationType.FoundBiomeIce,
  [Biome.WASTELAND]: NotificationType.FoundBiomeWasteland,
  [Biome.LAVA]: NotificationType.FoundBiomeLava,
  [Biome.CORRUPTED]: NotificationType.FoundBiomeCorrupted,
};
function getNotificationTypeFromPlanetBiome(biome: Biome): NotificationType {
  if (!biome) {
    throw new Error("Biome is a required to get a NotificationType");
  }
  return BiomeNotificationMap[biome];
}

export type NotificationInfo = {
  type: NotificationType;
  message: React.ReactNode;
  icon: React.ReactNode;
  id: string;
  color?: string;
  txData?: TxIntent;
  txStatus?: EthTxStatus;
  action?: { label: string; onClick: () => void };
};

export const enum NotificationManagerEvent {
  Notify = "Notify",
  ClearNotification = "ClearNotification",
}

class NotificationManager extends EventEmitter {
  static instance: NotificationManager;

  private constructor() {
    super();
  }

  static getInstance(): NotificationManager {
    if (!NotificationManager.instance) {
      NotificationManager.instance = new NotificationManager();
    }

    return NotificationManager.instance;
  }

  private getIcon(type: NotificationType) {
    switch (type) {
      case NotificationType.TxInitError:
        return <TxDeclined height={"48px"} width={"48px"} />;
      case NotificationType.FoundSilverBank:
        return <Quasar height={"48px"} width={"48px"} />;
        break;
      case NotificationType.FoundSpace:
        return <FoundSpace height={"64px"} width={"64px"} />;
        break;
      case NotificationType.FoundDeepSpace:
        return <FoundDeepSpace height={"64px"} width={"64px"} />;
        break;
      case NotificationType.FoundDeadSpace:
        return <FoundDeadSpace height={"64px"} width={"64px"} />;
        break;
      case NotificationType.FoundPirates:
        return <FoundPirates height={"48px"} width={"48px"} />;
        break;
      case NotificationType.FoundSilver:
        return <FoundSilver height={"48px"} width={"48px"} />;
        break;
      case NotificationType.FoundTradingPost:
        return <FoundTradingPost height={"48px"} width={"48px"} />;
        break;

      case NotificationType.FoundFoundry:
        return <FoundRuins height={"64px"} width={"64px"} />;
        break;
      case NotificationType.FoundBiomeOcean:
        return <FoundOcean height={"64px"} width={"64px"} />;
        break;
      case NotificationType.FoundBiomeForest:
        return <FoundForest height={"64px"} width={"64px"} />;
        break;
      case NotificationType.FoundBiomeGrassland:
        return <FoundGrassland height={"64px"} width={"64px"} />;
        break;
      case NotificationType.FoundBiomeTundra:
        return <FoundTundra height={"64px"} width={"64px"} />;
        break;
      case NotificationType.FoundBiomeSwamp:
        return <FoundSwamp height={"64px"} width={"64px"} />;
        break;
      case NotificationType.FoundBiomeDesert:
        return <FoundDesert height={"64px"} width={"64px"} />;
        break;
      case NotificationType.FoundBiomeIce:
        return <FoundIce height={"64px"} width={"64px"} />;
        break;
      case NotificationType.FoundBiomeWasteland:
        return <FoundWasteland height={"64px"} width={"64px"} />;
        break;
      case NotificationType.FoundBiomeLava:
        return <FoundLava height={"64px"} width={"64px"} />;
        break;
      case NotificationType.FoundBiomeCorrupted:
        return <FoundCorrupted height={"64px"} width={"64px"} />;
        break;
      case NotificationType.PlanetAttacked:
        return <PlanetAttacked height={"48px"} width={"48px"} />;
        break;
      case NotificationType.PlanetLost:
        return <PlanetLost height={"48px"} width={"48px"} />;
        break;
      case NotificationType.PlanetWon:
        return <PlanetConquered height={"48px"} width={"48px"} />;
        break;
      case NotificationType.PlanetSupportedByGuild:
        //PUNK TODO: change the icon
        return <PlanetConquered height={"48px"} width={"48px"} />;
        break;
      case NotificationType.ArtifactProspected:
        return <ArtifactProspected height={"48px"} width={"48px"} />;
        break;
      case NotificationType.ArtifactFound:
        return <ArtifactFound height={"48px"} width={"48px"} />;
      default:
        return <Generic height={"48px"} width={"48px"} />;
        break;
    }
  }

  reallyLongNotification() {
    let message = "";

    for (let i = 0; i < 100; i++) {
      message += "lol ";
    }

    this.emit(NotificationManagerEvent.Notify, {
      type: NotificationType.Generic,
      message,
      id: getRandomActionId(),
      icon: this.getIcon(NotificationType.Generic),
    });
  }

  clearNotification(id: string) {
    this.emit(NotificationManagerEvent.ClearNotification, id);
  }

  notify(
    type: NotificationType,
    message: React.ReactNode,
    id = getRandomActionId(),
    action?: NotificationInfo["action"],
  ): void {
    this.emit(NotificationManagerEvent.Notify, {
      type,
      message,
      id,
      action,
      icon: this.getIcon(type),
    });
  }

  welcomePlayer(): void {
    this.notify(
      NotificationType.WelcomePlayer,
      <span>{t("欢迎进入游戏。点击星球名定位，点击 × 标为已读。")}</span>,
    );
  }

  foundSpace(chunk: Chunk): void {
    this.notify(
      NotificationType.FoundSpace,
      <span>
        <CenterChunkLink chunk={chunk}>{t("发现太空区域")}</CenterChunkLink>
      </span>,
    );
  }

  foundDeepSpace(chunk: Chunk): void {
    this.notify(
      NotificationType.FoundDeepSpace,
      <span>
        <CenterChunkLink chunk={chunk}>{t("发现深空区域")}</CenterChunkLink>
      </span>,
    );
  }

  foundDeadSpace(chunk: Chunk): void {
    this.notify(
      NotificationType.FoundDeadSpace,
      <span>
        <CenterChunkLink chunk={chunk}>{t("发现死寂空间")}</CenterChunkLink>
      </span>,
    );
  }

  foundSilver(planet: Planet): void {
    this.notify(
      NotificationType.FoundSilver,
      <span>
        <PlanetNameLink planet={planet} /> {t("发现银矿")}
      </span>,
    );
  }

  foundSilverBank(planet: Planet): void {
    this.notify(
      NotificationType.FoundSilverBank,
      <span>
        <PlanetNameLink planet={planet} /> {t("发现类星体")}
      </span>,
    );
  }

  foundTradingPost(planet: Planet): void {
    this.notify(
      NotificationType.FoundTradingPost,
      <span>
        <PlanetNameLink planet={planet} /> {t("发现时空裂隙")}
      </span>,
    );
  }

  foundPirates(planet: Planet): void {
    this.notify(
      NotificationType.FoundPirates,
      <span>
        <PlanetNameLink planet={planet} /> {t("发现太空海盗")}
      </span>,
    );
  }

  foundComet(planet: Planet): void {
    this.notify(
      NotificationType.FoundComet,
      <span>
        <PlanetNameLink planet={planet} /> {t("发现彗星，星球的一项属性翻倍")}
      </span>,
    );
  }

  foundBiome(planet: LocatablePlanet): void {
    this.notify(
      getNotificationTypeFromPlanetBiome(planet.biome),
      <span>
        <PlanetNameLink planet={planet} /> · {t("发现生态")}{" "}
        {biomeName(planet.biome)}
      </span>,
    );
  }

  foundFoundry(planet: LocatablePlanet): void {
    this.notify(
      NotificationType.FoundFoundry,
      <span>
        <PlanetNameLink planet={planet} /> {t("发现铸造厂")}
      </span>,
    );
  }
  artifactProspected(planet: LocatablePlanet): void {
    this.notify(
      NotificationType.ArtifactProspected,
      <span>
        <PlanetNameLink planet={planet} /> {t("勘探完成")}
      </span>,
    );
  }

  artifactFound(planet: LocatablePlanet, artifact: Artifact): void {
    this.notify(
      NotificationType.ArtifactFound,
      <span>
        <PlanetNameLink planet={planet} /> · {t("发现神器")}{" "}
        <ArtifactNameLink id={artifact.id} />{" "}
        <ArtifactRarityLabelAnim rarity={artifact.rarity} />{" "}
        <ArtifactBiomeText artifact={artifact} />{" "}
        <ArtifactTypeText artifact={artifact} />
      </span>,
    );
  }
  planetConquered(planet: LocatablePlanet): void {
    this.notify(
      NotificationType.PlanetWon,
      <span>
        <PlanetNameLink planet={planet} /> {t("已占领")}
      </span>,
    );
  }
  planetLost(planet: LocatablePlanet): void {
    this.notify(
      NotificationType.PlanetLost,
      <span>
        <PlanetNameLink planet={planet} /> {t("已失守")}
      </span>,
    );
  }
  planetAttacked(planet: LocatablePlanet): void {
    this.notify(
      NotificationType.PlanetAttacked,
      <span>
        <PlanetNameLink planet={planet} /> {t("遭到攻击")}
      </span>,
    );
  }

  planetSupportedByGuild(planet: LocatablePlanet): void {
    this.notify(
      NotificationType.PlanetSupportedByGuild,
      <span>
        <PlanetNameLink planet={planet} /> {t("收到公会增援")}
      </span>,
    );
  }

  planetCanUpgrade(planet: Planet): void {
    this.notify(
      NotificationType.CanUpgrade,
      <span>
        <PlanetNameLink planet={planet} /> {t("可以升级")}
      </span>,
      "upgrade:" + planet.locationId,
    );
  }

  balanceEmpty(): void {
    this.notify(
      NotificationType.BalanceEmpty,
      <span>
        {t("账户余额不足。")} <FAQ04Link>{t("查看帮助")}</FAQ04Link>
      </span>,
    );
  }

  receivedPlanet(planet: Planet) {
    this.notify(
      NotificationType.ReceivedPlanet,
      <span>
        {t("收到星球")} <PlanetNameLink planet={planet} />{" "}
        {!isLocatable(planet) && t("请向转让方询问坐标。")}
      </span>,
    );
  }

  txInitError(methodName: ContractMethodName, failureReason: string) {
    this.notify(
      NotificationType.TxInitError,
      <span>
        {methodName} {t("操作失败")} · {failureReason}
      </span>,
    );
  }
}

export default NotificationManager;
