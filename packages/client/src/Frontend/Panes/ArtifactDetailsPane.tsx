import { EMPTY_ADDRESS } from "@df/constants";
import { artifactCooldownHoursMap, isSpaceShip } from "@df/gamelogic";
import { artifactName, getPlanetName } from "@df/procedural";
import type { Artifact, ArtifactId, EthAddress, Upgrade } from "@df/types";
import {
  ArtifactRarityNames,
  ArtifactStatusNames,
  ArtifactType,
  TooltipName,
} from "@df/types";
import { range } from "@df/utils/number";
import { useState } from "react";
import TimeAgo from "react-timeago";
import styled from "styled-components";

import type { StatIdx } from "../../_types/global/GlobalTypes";
import { getUpgradeStat } from "../../Backend/Utils/Utils";
import { ArtifactImage } from "../Components/ArtifactImage";
import { Spacer } from "../Components/CoreUI";
import { StatIcon } from "../Components/Icons";
import {
  ArtifactRarityLabelAnim,
  ArtifactTypeText,
} from "../Components/Labels/ArtifactLabels";
import { ArtifactBiomeLabelAnim } from "../Components/Labels/BiomeLabels";
import { AccountLabel } from "../Components/Labels/Labels";
import { ReadMore } from "../Components/ReadMore";
import { Green, Red, Text, Text2, White } from "../Components/Text";
import { TextPreview } from "../Components/TextPreview";
import { formatDuration } from "../Components/TimeUntil";
import dfstyles from "../Styles/dfstyles";
import { useArtifact, useUIManager } from "../Utils/AppHooks";
import { ArtifactChangeImageType } from "./ManagePlanetArtifacts/ArtifactChangeImageType";
import { TooltipTrigger } from "./Tooltip";

const StatsContainer = styled.div`
  flex-grow: 1;
`;

const ArtifactDetailsHeader = styled.div`
  min-height: 25px;
  display: flex;
  flex-direction: row;

  & > div::last-child {
    flex-grow: 1;
  }

  .statrow {
    display: flex;
    flex-direction: row;
    justify-content: space-between;
    align-items: center;

    & > span:first-child {
      margin-right: 1.5em;
    }

    & > span:last-child {
      text-align: right;
      width: 6em;
      flex-grow: 1;
    }
  }
`;

export function UpgradeStatInfo({
  upgrades,
  stat,
}: {
  upgrades: (Upgrade | undefined)[];
  stat: StatIdx;
}) {
  let mult = 100;

  for (const upgrade of upgrades) {
    if (upgrade) {
      mult *= getUpgradeStat(upgrade, stat) / 100;
    }
  }

  if (mult === 100) {
    return null;
  }

  const statName = [
    TooltipName.Energy,
    TooltipName.EnergyGrowth,
    TooltipName.Range,
    TooltipName.Speed,
    TooltipName.Defense,
  ][stat];

  return (
    <div className="statrow">
      <TooltipTrigger name={statName}>
        <StatIcon stat={stat} />
      </TooltipTrigger>
      <span>
        {mult > 100 && <Green>+{Math.round(mult - 100)}%</Green>}
        {mult < 100 && <Red>-{Math.round(100 - mult)}%</Red>}
      </span>
    </div>
  );
}

const StyledArtifactDetailsBody = styled.div`
  & > div:first-child p {
    text-decoration: underline;
  }

  & .row {
    display: flex;
    flex-direction: row;
    justify-content: space-between;

    & > span:first-child {
      color: ${dfstyles.colors.subtext};
    }

    & > span:last-child {
      text-align: right;
    }
  }

  & .link {
    &:hover {
      cursor: pointer;
      text-decoration: underline;
    }
  }
`;

const ArtifactName = styled.div`
  color: ${dfstyles.colors.text};
  font-weight: bold;
`;

const ArtifactNameSubtitle = styled.div`
  color: ${dfstyles.colors.subtext};
  margin-bottom: 8px;
`;

export function ArtifactDetailsBody({
  artifactId,
}: {
  artifactId: ArtifactId;
}) {
  const uiManager = useUIManager();
  const artifactWrapper = useArtifact(uiManager, artifactId);
  const artifact = artifactWrapper.value;

  if (!artifact) {
    return null;
  }

  const account = (addr: EthAddress) => {
    return <TextPreview text={addr} />;
  };

  const owner = () => {
    if (!artifact) {
      return "";
    }
    return account(artifact.currentOwner);
  };

  const planetArtifactName = (a: Artifact): string | undefined => {
    const onPlanet = uiManager?.getArtifactPlanet(a);
    if (!onPlanet) {
      return undefined;
    }
    return getPlanetName(onPlanet);
  };

  const planetClicked = (): void => {
    if (artifact.onPlanetId) {
      uiManager?.setSelectedId(artifact.onPlanetId);
    }
  };

  return (
    <div className="artifact-details-pane-body">
      <div style={{ display: "inline-block" }}>
        <ArtifactImage artifact={artifact} size={32} />
      </div>
      <Spacer width={8} />
      <div style={{ display: "inline-block" }}>
        {isSpaceShip(artifact.artifactType) ? (
          <>
            <ArtifactName>
              <ArtifactTypeText artifact={artifact} />
            </ArtifactName>
            <ArtifactNameSubtitle>
              {artifactName(artifact)}
            </ArtifactNameSubtitle>
          </>
        ) : (
          <>
            <ArtifactName>{artifactName(artifact)}</ArtifactName>
            <ArtifactNameSubtitle>
              <ArtifactRarityLabelAnim rarity={artifact.rarity} />{" "}
              <ArtifactBiomeLabelAnim artifact={artifact} />{" "}
              <ArtifactTypeText artifact={artifact} />
            </ArtifactNameSubtitle>
          </>
        )}
      </div>

      <div>
        {artifact.chargeUpgrade && (
          <>
            <Green>Charge Stats Change</Green>
            <ArtifactDetailsHeader>
              <StatsContainer>
                {range(0, 5).map((val) => (
                  <UpgradeStatInfo
                    upgrades={[artifact.chargeUpgrade]}
                    stat={val}
                    key={val}
                  />
                ))}
              </StatsContainer>
            </ArtifactDetailsHeader>
          </>
        )}

        {artifact.activateUpgrade && (
          <>
            <Green>Activate Stats Change</Green>
            <ArtifactDetailsHeader>
              <StatsContainer>
                {range(0, 5).map((val) => (
                  <UpgradeStatInfo
                    upgrades={[artifact.activateUpgrade]}
                    stat={val}
                    key={val}
                  />
                ))}
              </StatsContainer>
            </ArtifactDetailsHeader>
          </>
        )}
      </div>

      {isSpaceShip(artifact.artifactType) && (
        <ArtifactDescription collapsable={false} artifact={artifact} />
      )}

      <StyledArtifactDetailsBody>
        {!isSpaceShip(artifact.artifactType) && (
          <NewArtifactDescription artifact={artifact} />
        )}
        <Spacer height={8} />

        <div className="row">
          <span>Located On</span>
          {planetArtifactName(artifact) ? (
            <span className="link" onClick={planetClicked}>
              {planetArtifactName(artifact)}
            </span>
          ) : (
            <span>n / a</span>
          )}
        </div>

        {artifact.controller === EMPTY_ADDRESS && (
          <div className="row">
            <span>Owner</span>
            <span>{owner()}</span>
          </div>
        )}
        <div className="row artifact-id-container">
          <span>ID</span>
          <TextPreview text={artifact.id} />
        </div>

        <div className="row">
          <span>Round</span>
          <TextPreview text={(BigInt("0x" + artifact.id) >> 24n).toString()} />
        </div>

        {artifact.controller !== EMPTY_ADDRESS && (
          <div className="row">
            <span>Controller</span>
            <span>
              <AccountLabel ethAddress={artifact.controller} />
            </span>
          </div>
        )}
        <ArtifactChangeImageType artifactId={artifact.id} />
      </StyledArtifactDetailsBody>
    </div>
  );
}

function NewArtifactDescription({
  artifact,
  collapsable,
}: {
  artifact: Artifact;
  collapsable?: boolean;
}) {
  const [expanded, setExpanded] = useState(!collapsable);
  const uiManager = useUIManager();

  const wormholeShrinkLevels = [0, 2, 4, 8, 16, 32];

  if (!expanded) {
    return (
      <Text>
        <div style={{ cursor: "pointer" }} onClick={() => setExpanded(true)}>
          ▼ Show Details
        </div>
      </Text>
    );
  }

  return (
    <Text>
      {collapsable && (
        <div style={{ cursor: "pointer" }} onClick={() => setExpanded(false)}>
          ▲ Hide Details
        </div>
      )}

      {artifact.artifactType === ArtifactType.Bomb && (
        <div>
          <Green>Description:</Green> A powerful explosive device that can be
          used to destroy planets. You need to choose a target planet for
          starting charging. After charging is complete, you can activate it
          which will consume energy to launch it at the designated target. When
          it reaches the target it will explode, giving all players{" "}
          <span style={{ color: "#ffff00" }}>
            {Math.floor(300 / uiManager.getCurrentTickerRate())} seconds
          </span>{" "}
          to destroy planets within the pink circle radius including the target.
        </div>
      )}

      {artifact.artifactType === ArtifactType.BloomFilter && (
        <div>
          <Green>Description:</Green> When activated refills your planet&apos;s
          energy to their respective maximum values.
        </div>
      )}

      {artifact.artifactType === ArtifactType.Wormhole && (
        <div>
          <Green>Description:</Green> A device that creates a portal between two
          planets, allowing instant travel between them. When activated, the
          distance between the two connected planets is reduced by a factor of{" "}
          <span style={{ color: "#ffff00" }}>
            {wormholeShrinkLevels[artifact.rarity]}
          </span>
          x.
        </div>
      )}

      {artifact.artifactType === ArtifactType.PhotoidCannon && (
        <div>
          <Green>Description:</Green> A powerful weapon that can be used to
          attack planets from afar. When activated, it will fire a devastating
          beam at the target planet. During charging, it reduces the
          planet&apos;s defense. Once charged, you can activate it and then the
          next move will be able to go further and faster.
        </div>
      )}

      {artifact.reqLevel !== undefined && artifact.reqLevel !== 0 && (
        <div>
          <Green>Required Level:</Green> {artifact.reqLevel & 0xff} -{" "}
          {(artifact.reqLevel >> 8) - 1}
        </div>
      )}

      {artifact.reqPopulation !== undefined &&
        artifact.reqPopulation !== 0n && (
          <div>
            <Green>Required Energy:</Green> {artifact.reqPopulation.toString()}
          </div>
        )}

      {artifact.reqSilver !== undefined && artifact.reqSilver !== 0n && (
        <div>
          <Green>Required Silver:</Green> {artifact.reqSilver.toString()}
        </div>
      )}

      <div>
        <Green>Properties:</Green>{" "}
        {artifact.durable ? "Durable" : "Not Durable"},{" "}
        {artifact.reusable ? "Reusable" : "Single Use"}
      </div>

      {artifact.charge !== undefined && artifact.charge > 0 && (
        <div>
          <Green>Charge Time:</Green>{" "}
          {formatDuration(
            Math.floor(
              (artifact.charge / uiManager.getCurrentTickerRate()) * 1000,
            ),
          )}
          {artifact.chargeTick !== undefined && artifact.chargeTick > 0 && (
            <>
              <br />
              <Green>Last Charged:</Green>{" "}
              <TimeAgo date={uiManager.convertTickToMs(artifact.chargeTick)} />
            </>
          )}
        </div>
      )}

      {artifact.cooldown !== undefined && artifact.cooldown > 0 && (
        <div>
          <Green>Cooldown:</Green>{" "}
          {formatDuration(
            Math.floor(
              (artifact.cooldown / uiManager.getCurrentTickerRate()) * 1000,
            ),
          )}
          {artifact.cooldownTick !== undefined && artifact.cooldownTick > 0 && (
            <>
              <br />
              <Green>Last Cooldown:</Green>{" "}
              <TimeAgo
                date={uiManager.convertTickToMs(artifact.cooldownTick)}
              />
            </>
          )}
        </div>
      )}

      {artifact.activateTick !== undefined && artifact.activateTick > 0 && (
        <div>
          <Green>Last Activated:</Green>{" "}
          <TimeAgo date={uiManager.convertTickToMs(artifact.activateTick)} />
        </div>
      )}

      <div>
        <Green>Status:</Green> {ArtifactStatusNames[artifact.status ?? 0]}
      </div>
    </Text>
  );
}

function ArtifactDescription({
  artifact,
  collapsable,
}: {
  artifact: Artifact;
  collapsable?: boolean;
}) {
  let content;
  const rarityName = ArtifactRarityNames[artifact.rarity];

  const wormholeShrinkLevels = [0, 2, 4, 8, 16, 32];

  const maxLevelsPlanetaryShield = [0, 2, 4, 6, 8, 9];
  const maxLevelPlanetaryShield = maxLevelsPlanetaryShield[artifact.rarity];

  const maxLevelsBlackDomain = [0, 2, 4, 6, 8, 9];
  const maxLevelBlackDomain = maxLevelsBlackDomain[artifact.rarity];

  const maxLevelsBloomFilter = [0, 2, 4, 6, 8, 9];
  const maxLevelBloomFilter = maxLevelsBloomFilter[artifact.rarity];

  const photoidRanges = [0, 2, 2, 2, 2, 2];
  const photoidSpeeds = [0, 5, 10, 15, 20, 25];

  const maxLevelsIceLink = [0, 2, 4, 6, 8, 9];
  const maxLevelIceLink = maxLevelsIceLink[artifact.rarity];

  const maxLevelsFireLink = [0, 2, 4, 6, 8, 9];
  const maxLevelFireLink = maxLevelsFireLink[artifact.rarity];

  const maxLevelsStellarShield = [0, 2, 4, 6, 8, 9];
  const maxLevelStellarShield = maxLevelsStellarShield[artifact.rarity];

  const genericSpaceshipDescription = (
    <>Can move between planets without sending energy.</>
  );

  switch (artifact.artifactType) {
    case ArtifactType.Wormhole:
      content = (
        <Text>
          <div>
            <Green>INTRO: </Green>When activated, shortens the distance between
            this planet and another one. All moves between those two planets
            decay less energy, and complete faster.
          </div>
          <div>
            <Green>DETIAL: </Green>Because this one is{" "}
            <White>{rarityName}</White>, it shrinks the distance by a factor of{" "}
            <White>{wormholeShrinkLevels[artifact.rarity]}</White>x.
          </div>

          <div>
            <Green>ACTIVATION: </Green> The source planet and target planet must
            be yours.
          </div>

          <div>
            <Green>DEACTIVATION: </Green>The artifact does not disappear after
            deactivation, but you have to wait for{" "}
            <White>{artifactCooldownHoursMap[ArtifactType.Wormhole]}</White> hrs
            before activating it again.
          </div>

          <div>
            <Red>
              NOTE: Energy sent through your wormhole to a planet you do not
              control does not arrive.
            </Red>
          </div>
        </Text>
      );
      break;

    case ArtifactType.PlanetaryShield:
      content = (
        <Text>
          <div>
            <Green>INTRO: </Green>Activate the planetary shield to gain a
            defense bonus on your planet, at the expense of range and speed.
          </div>
          <div>
            <Green>LEVEL: </Green>Because this one is{" "}
            <White>{rarityName}</White>, it can activate on planets up to level{" "}
            <White>{maxLevelPlanetaryShield}</White>.
          </div>
          <div>
            <Green>DEACTIVATION: </Green>When this artifact is deactivated, it
            will disappear and your planet&apos;s stats are reverted--so use it
            wisely!
          </div>
        </Text>
      );
      break;
    case ArtifactType.BlackDomain:
      content = (
        <Text>
          <div>
            <Green>INTRO: </Green>When activated, permanently disables target
            planet. It&apos;ll still be others, but the owner won&apos;t be able
            to do anything with it. It turns completely black too. Just ...
            gone.
          </div>
          <div>
            <Green>LEVEL: </Green>Because this one is{" "}
            <White>{rarityName}</White>, it can activate on planets up to level{" "}
            <White>{maxLevelBlackDomain}</White>.
          </div>
          <div>
            <Green>ACTIVATION: </Green>This artifact is consumed on activation.
          </div>
        </Text>
      );
      break;

    case ArtifactType.PhotoidCannon:
      content = (
        <Text>
          <div>
            <Green>INTRO: </Green> Ahh, the Photoid Canon. Activate it, wait
            four hours. Because this one is <White>{rarityName}</White>, the
            next move you send will be able to go{" "}
            <White>{photoidRanges[artifact.rarity]}</White>x further and{" "}
            <White>{photoidSpeeds[artifact.rarity]}</White>x faster. During the
            4 hour waiting period, your planet&apos;s defense is temporarily
            decreased. This artifact is consumed once the canon is fired.
          </div>

          <div>
            <Green>DEACTIVATION: </Green>When this artifact is deactivated, it
            will disappear and your planet&apos;s stats are reverted--so use it
            wisely!
          </div>

          <div>
            <Green>NOTE: </Green>If target planet with active Stellar Shield,
            Photoid Canon rarity need {">="} Stellar Sheild rarity.
          </div>
        </Text>
      );
      // content = (
      //   <Text>
      //     <Text>
      //       Ahh, the Photoid Canon. Activate it, wait for sometimes. The next move you send will be
      //       able to arrive in a very short time. During the waiting period, your planet's defense is
      //       temporarily decreased.
      //     </Text>
      //     <Text2> This artifact is consumed once the canon is fired. </Text2>
      //     <Text>The quick move can be defended by stellar Shield. </Text>
      //   </Text>
      // );
      break;

    case ArtifactType.BloomFilter:
      // content = (
      //   <Text>
      //     When activated refills your planet's energy and silver to their respective maximum values.
      //     How it does this, we do not know. Because this one is <White>{rarityName}</White>, it
      //     works on planets up to level <White>{maxLevelBloomFilter}</White>. This artifact is
      //     consumed on activation.
      //   </Text>
      // );
      content = (
        <Text>
          <div>
            <Green>INTRO: </Green> When activated refills your planet&apos;s
            energy to their respective maximum values.
          </div>
          <div>
            <Green>LEVEL: </Green>Because this one is{" "}
            <White>{rarityName}</White>, it works on planets up to level{" "}
            <White>{maxLevelBloomFilter}</White>.
          </div>
          <div>
            <Green>ACTIVATION: </Green>This artifact is consumed on activation.
          </div>
        </Text>
      );
      break;

    case ArtifactType.IceLink:
      content = (
        <Text>
          <Text>
            When activated, source planet & target planet will be frozen.
          </Text>
          <Text>
            Because this one is <White>{rarityName}</White>, it can be activated
            on planets up to level <White>{maxLevelIceLink}</White>.
          </Text>

          <Text2>
            {" "}
            Source planet level must be {">="} target planet level.
          </Text2>

          <Text> Target planet must be owned by others.</Text>

          <Text2>
            You can choose to deactivate this artifact. However, ice link will
            disappear after deactivation.
          </Text2>
        </Text>
      );
      break;

    case ArtifactType.FireLink:
      content = (
        <Text>
          <Text>
            Activate on your own planet, can only connect to a planet where
            someone else has activated iceLink
          </Text>
          <Text>
            Because this one is <White>{rarityName}</White>, it can be activated
            on planets up to level <White>{maxLevelFireLink}</White>.
          </Text>
          <Text2>
            {" "}
            Source planet level must be {">="} target planet level.
          </Text2>

          <Text>
            The effect of a fire link activation is: cancel the effect of ice
            link activation.
          </Text>
          <Text2> Fire link will disappear after activation.</Text2>
        </Text>
      );
      break;

    case ArtifactType.Kardashev:
      content = (
        <Text>
          <div>
            <Green>INTRO: </Green> after activating Kardashev artifact then you
            can do kardashev operation on this planet to create blue circle.
          </div>

          <div>
            <Green>DEACTIVATION: </Green>This artifact will not disappear after
            deactivation.
          </div>
          <div>
            <Green>NOTE: </Green> When doing kardashev operation on this planet,
            the Kardashev artifact will disappear.
          </div>
        </Text>
      );
      break;

    case ArtifactType.Bomb:
      content = (
        <Text>
          <div>
            <Green>INTRO: </Green> after activating Bomb artifact then you can
            drop bomb on this planet to create pink circle.
          </div>

          <div>
            <Green>DEACTIVATION: </Green>This artifact will not disappear after
            deactivation.
          </div>

          <div>
            <Green>NOTE: </Green> When dropping bomb on this planet, the Bomb
            artifact will disappear.
          </div>
        </Text>
      );
      break;

    case ArtifactType.StellarShield:
      content = (
        <Text>
          <div>
            <Green>INTRO-1: </Green> If Stellar Shield is activated on the
            target planet, it can resist a photoid cannon&apos;s quick move
            attack.
          </div>
          <div>
            <Green>INTRO-2: </Green> When a planet is within the pink circle,
            activating this artifact on that planet prevents it from being
            pinked(destroyed).
          </div>
          <div>
            <Green>LEVEL: </Green> Because this one is{" "}
            <White>{rarityName}</White>, it can be activated on planets up to
            level <White>{maxLevelStellarShield}</White>.
          </div>
          <div>
            <Green>DEACTIVATION: </Green>This artifact will not disappear after
            deactivation.
          </div>
        </Text>
      );
      break;

    case ArtifactType.Avatar:
      content = (
        <Text>
          <div>
            <Green>INTRO: </Green> can choose to show different avatars on
            planet.
          </div>

          <div>
            <Green>DEACTIVATION: </Green>This artifact will not disappear after
            deactivation.
          </div>
        </Text>
      );
      break;
    case ArtifactType.ShipMothership:
      content = (
        <Text>
          Doubles energy regeneration of the planet that it is currently on.{" "}
          {genericSpaceshipDescription}
        </Text>
      );
      break;
    case ArtifactType.ShipCrescent:
      content = (
        <Text>
          Activate to convert an un-owned planet whose level is more than 0 into
          an Asteroid Field. <Red>Can only be used once.</Red>{" "}
          {genericSpaceshipDescription}
        </Text>
      );
      break;
    case ArtifactType.ShipGear:
      content = (
        <Text>
          Allows you to prospect planets, and subsequently find artifacts on
          them. {genericSpaceshipDescription}
        </Text>
      );
      break;
    case ArtifactType.ShipTitan:
      content = (
        <Text>
          Pauses energy and silver regeneration on the planet it&apos;s on.{" "}
          {genericSpaceshipDescription}
        </Text>
      );
      break;

    case ArtifactType.ShipPink:
      content = (
        <Text>
          Activate Pink Ship to drop a nuclear bomb. This nuclear bomb will put
          all planets in the pink circle area in danger.
          {genericSpaceshipDescription}
        </Text>
      );
      break;

    case ArtifactType.ShipWhale:
      content = (
        <Text>
          Doubles the silver regeneration of the planet that it is currently on.{" "}
          {genericSpaceshipDescription}
        </Text>
      );
      break;
  }

  if (content) {
    return (
      <div>
        {collapsable ? (
          <ReadMore height={"1.2em"} toggleButtonMargin={"0em"}>
            {content}
          </ReadMore>
        ) : (
          content
        )}
      </div>
    );
  }

  return null;
}
