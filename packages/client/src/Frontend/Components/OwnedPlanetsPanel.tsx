import { OrderButton } from "@frontend/Components/OrderSpinner";
import { artifactActionKey } from "@backend/BrowserWallet/assetWalletActions";
import { localGame } from "@backend/BrowserWallet/tagai";
import {
  EMPTY_ADDRESS,
  MAX_ARTIFACT_TYPE,
  MIN_ARTIFACT_TYPE,
} from "@df/constants";
import { formatNumber, isLocatable } from "@df/gamelogic";
import { getPlanetName, getPlanetNameHash } from "@df/procedural";
import type {
  ArtifactId,
  LocationId,
  MaterialType,
  Planet,
  RevealedCoords,
} from "@df/types";
import { ArtifactInventory, ArtifactGallery } from "./ArtifactMarket";
import { getAddress } from "viem";
import { PlanetType } from "@df/types";
import { t } from "@frontend/i18n/locale";
import { useMUD } from "@mud/MUDContext";
import { memo, useEffect, useMemo, useReducer, useState } from "react";
import styled from "styled-components";

import { getPlanetRank } from "../../Backend/Utils/Utils";
import { displayPlayerName, shortAddress } from "../Pages/homeLeaderboard";
import { PlanetThumb } from "../Panes/PlanetDexPane";
import { useUIManager } from "../Utils/AppHooks";
import {
  getMaterialColor,
  materialNames as MATERIAL_NAME,
} from "../Utils/materialColor";
import { artifactTutorials } from "../Utils/tutorialVideos";
import type { PlanetShortcutControls } from "../Utils/usePlanetShortcuts";
import { PlanetLink } from "../Views/PlanetLink";
import { SortableTable } from "../Views/SortableTable";
import { ArtifactHelp } from "./ArtifactHelp";
import { ArtifactImage } from "./ArtifactImage";
import { submitArtifactAction, type FinalArtifactLine } from "./artifactOrders";
import { ArtifactUseActions } from "./ArtifactUseActions";
import { PlanetShortcutInput } from "./PlanetShortcutInput";
import {
  GameListPanel,
  ListButton,
  ListEmpty,
  ListTable,
} from "./GameListPanel";

import { TutorialVideoGrid } from "./TutorialVideoGrid";

const ArtifactTabs = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 12px;
`;

const ArtifactTab = styled(ListButton)`
  &[aria-pressed="true"] {
    color: #82ffe4;
    border-color: #4eb7ac;
  }
`;

const ArtifactTutorials = styled.div`
  padding: 14px 12px 18px;
`;

export const PLANET_TYPE_NAME: Record<number, string> = {
  [PlanetType.PLANET]: t("行星"),
  [PlanetType.SILVER_MINE]: t("小行星带"),
  [PlanetType.RUINS]: t("铸造厂"),
  [PlanetType.TRADING_POST]: t("时空裂隙"),
  [PlanetType.SILVER_BANK]: t("类星体"),
};

export { MATERIAL_NAME };

const TYPE_ORDER = [
  PlanetType.PLANET,
  PlanetType.SILVER_MINE,
  PlanetType.RUINS,
  PlanetType.TRADING_POST,
  PlanetType.SILVER_BANK,
];

type Traffic = { hostile: number; friendly: number };

const Filters = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 9px 12px;
  border-bottom: 1px solid #28394e;
`;

const FilterButton = styled(ListButton)`
  background: transparent;
  border-color: #283e55;
  color: #b4c6dc;
  font-size: 12px;

  &[aria-pressed="true"] {
    background: #203b55;
    border-color: #4d7596;
    color: #e2f6ff;
  }

  span {
    margin-left: 5px;
    color: #9dc0db;
  }
`;

const Identity = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 116px;
  color: #edf5ff;
  font-weight: 650;
`;

const Thumbnail = styled.div`
  display: grid;
  width: 30px;
  height: 30px;
  flex: 0 0 30px;
  place-items: center;
  border: 1px solid #2d435b;
  border-radius: 6px;
  background: #131f31;
`;

const Coordinates = styled.span`
  white-space: nowrap;
  color: #a9bdd5;
  font-size: 12px;
`;

const Tag = styled.span<{ $color?: string }>`
  display: inline-block;
  padding: 2px 6px;
  border-radius: 4px;
  background: rgb(128 166 207 / 12%);
  color: ${({ $color }) => $color ?? "#b7cce4"};
  font-size: 11px;
  white-space: nowrap;
`;

const StatusList = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
`;

const Muted = styled.span`
  color: #a9bdd5;
  font-size: 12px;
`;

const Resource = styled.span<{ $silver?: boolean }>`
  color: ${({ $silver }) => ($silver ? "#f2d398" : "#e5f4ff")};
  font-weight: 650;
  white-space: nowrap;
`;

const Energy = styled.div`
  display: grid;
  min-width: 76px;
  gap: 4px;

  progress {
    width: 100%;
    height: 4px;
    appearance: none;
    overflow: hidden;
    border: 0;
    border-radius: 4px;
    background: #263a50;
    color: #77c8ef;
  }

  progress::-webkit-progress-bar {
    background: #263a50;
  }

  progress::-webkit-progress-value {
    background: #77c8ef;
  }

  progress::-moz-progress-bar {
    background: #77c8ef;
  }
`;

const PLANET_COLORS: Record<number, string> = {
  [PlanetType.SILVER_MINE]: "#f2d398",
  [PlanetType.RUINS]: "#d0bcff",
  [PlanetType.TRADING_POST]: "#8ee3cf",
  [PlanetType.SILVER_BANK]: "#a5d5ff",
};

/** 这个地址还持有的星球。地址大小写不一致也算同一人。 */
export function heldByAccount(planets: Planet[], account: string): Planet[] {
  const owner = account.toLowerCase();
  return planets.filter(
    (planet) => !planet.destroyed && planet.owner.toLowerCase() === owner,
  );
}

function trafficFor(
  planets: Planet[],
  account: string,
  voyages: { toPlanet: string; player: string; arrivalTick: number }[],
  tick: number,
): Map<string, Traffic> {
  const owned = new Set(planets.map((planet) => String(planet.locationId)));
  const traffic = new Map<string, Traffic>();
  for (const voyage of voyages) {
    const target = String(voyage.toPlanet);
    if (!owned.has(target) || voyage.arrivalTick <= tick) {
      continue;
    }
    const current = traffic.get(target) ?? { hostile: 0, friendly: 0 };
    if (voyage.player.toLowerCase() === account) {
      current.friendly += 1;
    } else {
      current.hostile += 1;
    }
    traffic.set(target, current);
  }
  return traffic;
}

function PlanetStatus({
  planet,
  traffic,
}: {
  planet: Planet;
  traffic?: Traffic;
}) {
  const upgraded = planet.upgradeState.reduce((sum, rank) => sum + rank, 0);
  const materials = (planet.materials ?? []).filter(
    (material) => material.materialId !== 0 && material.materialAmount > 0,
  );
  const hostile = traffic?.hostile ?? 0;
  const friendly = traffic?.friendly ?? 0;
  if (!hostile && !friendly && !upgraded && !materials.length)
    return <Muted>—</Muted>;

  return (
    <StatusList>
      {hostile > 0 && (
        <Tag $color="#ffad9d">
          {t("来袭")} {hostile}
        </Tag>
      )}
      {friendly > 0 && (
        <Tag $color="#98e7d3">
          {t("己方航行")} {friendly}
        </Tag>
      )}
      {upgraded > 0 && (
        <Tag $color="#d0bcff">
          {t("已升级")} {upgraded}
        </Tag>
      )}
      {materials.map(({ materialId, materialAmount }) => (
        <Tag
          key={materialId}
          $color={getMaterialColor(materialId as MaterialType)}
        >
          {MATERIAL_NAME[materialId] ?? t("材料")}{" "}
          {formatNumber(materialAmount)}
        </Tag>
      ))}
    </StatusList>
  );
}

function PlanetEnergy({ planet }: { planet: Planet }) {
  const percent =
    planet.energyCap > 0
      ? Math.max(0, Math.round((planet.energy / planet.energyCap) * 100))
      : undefined;
  return (
    <Energy>
      <Resource
        title={percent === undefined ? undefined : t("能量 {0}%", percent)}
      >
        {formatNumber(planet.energy)}
      </Resource>
      {percent !== undefined && (
        <progress
          max={100}
          value={Math.min(percent, 100)}
          aria-label={t("能量 {0}%", percent)}
        />
      )}
    </Energy>
  );
}

export function OwnedPlanetsPanel({
  shortcuts,
  onClose,
}: {
  shortcuts: PlanetShortcutControls;
  onClose: () => void;
}) {
  const uiManager = useUIManager();
  const [planets, setPlanets] = useState<Planet[]>([]);
  const [traffic, setTraffic] = useState<Map<string, Traffic>>(new Map());
  const [category, setCategory] = useState<number | "all">("all");

  useEffect(() => {
    let previous: string | undefined;
    const read = () => {
      const account = uiManager.getAccount()?.toLowerCase();
      if (account) {
        let tick = 0;
        try {
          tick = uiManager.getCurrentTick();
        } catch {
          tick = 0;
        }
        const held = heldByAccount(uiManager.getAllOwnedPlanets(), account);
        const nextTraffic = trafficFor(
          held,
          account,
          uiManager.getAllVoyages().map((voyage) => ({
            toPlanet: String(voyage.toPlanet),
            player: String(voyage.player),
            arrivalTick: voyage.arrivalTick,
          })),
          tick,
        );
        const signature = held
          .map((planet) => {
            const move = nextTraffic.get(String(planet.locationId));
            const materials = (planet.materials ?? [])
              .map(
                ({ materialId, materialAmount }) =>
                  `${materialId}:${materialAmount}`,
              )
              .join(",");
            return [
              planet.locationId,
              isLocatable(planet),
              planet.planetType,
              planet.planetLevel,
              Math.round(planet.energy),
              planet.energyCap,
              Math.round(planet.silver),
              planet.upgradeState.join(","),
              move?.hostile ?? 0,
              move?.friendly ?? 0,
              materials,
            ].join(":");
          })
          .join("|");
        if (signature !== previous) {
          previous = signature;
          setPlanets(held);
          setTraffic(nextTraffic);
        }
      } else if (previous !== "") {
        previous = "";
        setPlanets([]);
        setTraffic(new Map());
      }
    };
    read();
    const timer = window.setInterval(read, 500);
    return () => window.clearInterval(timer);
  }, [uiManager]);

  const counts = new Map<number, number>();
  for (const planet of planets) {
    counts.set(planet.planetType, (counts.get(planet.planetType) ?? 0) + 1);
  }
  const shown =
    category === "all"
      ? planets
      : planets.filter((planet) => planet.planetType === category);

  const headers = [
    t("星球"),
    t("快捷键"),
    t("坐标"),
    t("类型"),
    t("等级"),
    t("动态与材料"),
    t("能量"),
    t("银"),
  ];
  const alignments: Array<"r" | "c" | "l"> = [
    "l",
    "c",
    "l",
    "l",
    "r",
    "l",
    "r",
    "r",
  ];
  const columns = [
    (planet: Planet) => (
      <Identity>
        <Thumbnail aria-hidden="true">
          <PlanetThumb planet={planet} />
        </Thumbnail>
        {isLocatable(planet) ? (
          <PlanetLink planet={planet} guideTarget>
            {getPlanetName(planet)}
          </PlanetLink>
        ) : (
          <span>{getPlanetName(planet)}</span>
        )}
      </Identity>
    ),
    (planet: Planet) =>
      isLocatable(planet) ? (
        <PlanetShortcutInput planet={planet} shortcuts={shortcuts} />
      ) : (
        <Muted>—</Muted>
      ),
    (planet: Planet) => (
      <Coordinates>
        {isLocatable(planet)
          ? `(${Math.round(planet.location.coords.x)}, ${Math.round(planet.location.coords.y)})`
          : t("坐标未公开")}
      </Coordinates>
    ),
    (planet: Planet) => (
      <Tag $color={PLANET_COLORS[planet.planetType]}>
        {PLANET_TYPE_NAME[planet.planetType] ?? t("未知")}
      </Tag>
    ),
    (planet: Planet) => planet.planetLevel,
    (planet: Planet) => (
      <PlanetStatus
        planet={planet}
        traffic={traffic.get(String(planet.locationId))}
      />
    ),
    (planet: Planet) => <PlanetEnergy planet={planet} />,
    (planet: Planet) => (
      <Resource $silver>{formatNumber(planet.silver)}</Resource>
    ),
  ];
  const sortFunctions = [
    (left: Planet, right: Planet) =>
      getPlanetName(left).localeCompare(getPlanetName(right)),
    (left: Planet, right: Planet) =>
      (shortcuts.bindings[left.locationId] ?? "").localeCompare(
        shortcuts.bindings[right.locationId] ?? "",
      ),
    (left: Planet, right: Planet) => {
      const leftX = isLocatable(left) ? left.location.coords.x : 0;
      const rightX = isLocatable(right) ? right.location.coords.x : 0;
      if (leftX !== rightX) {
        return leftX - rightX;
      }
      const leftY = isLocatable(left) ? left.location.coords.y : 0;
      const rightY = isLocatable(right) ? right.location.coords.y : 0;
      return leftY - rightY;
    },
    (left: Planet, right: Planet) => left.planetType - right.planetType,
    (left: Planet, right: Planet) => right.planetLevel - left.planetLevel,
    (left: Planet, right: Planet) => {
      const leftTraffic = traffic.get(String(left.locationId));
      const rightTraffic = traffic.get(String(right.locationId));
      return (rightTraffic?.hostile ?? 0) - (leftTraffic?.hostile ?? 0);
    },
    (left: Planet, right: Planet) => right.energy - left.energy,
    (left: Planet, right: Planet) => right.silver - left.silver,
  ];

  return (
    <GameListPanel
      title={t("占领星球")}
      count={t("{0} 颗", planets.length)}
      width={900}
      guidePanel="owned-planets"
      guideClose="close-owned-planets"
      onClose={onClose}
      toolbar={
        planets.length > 0 && (
          <Filters role="group" aria-label={t("按星球类型筛选")}>
            <FilterButton
              type="button"
              aria-pressed={category === "all"}
              onClick={() => setCategory("all")}
            >
              {t("全部")}
              <span>{planets.length}</span>
            </FilterButton>
            {TYPE_ORDER.filter(
              (type) => counts.has(type) || category === type,
            ).map((type) => (
              <FilterButton
                key={type}
                type="button"
                aria-pressed={category === type}
                onClick={() => setCategory(type)}
              >
                {PLANET_TYPE_NAME[type]}
                <span>{counts.get(type) ?? 0}</span>
              </FilterButton>
            ))}
          </Filters>
        )
      }
    >
      {shown.length === 0 ? (
        <ListEmpty>
          {planets.length === 0 ? t("暂无占领的星球") : t("该类型暂无星球")}
        </ListEmpty>
      ) : (
        <ListTable $minWidth={760}>
          <SortableTable
            rows={shown}
            getRowKey={(planet) => planet.locationId}
            headers={headers}
            columns={columns}
            sortFunctions={sortFunctions}
            alignments={alignments}
          />
        </ListTable>
      )}
    </GameListPanel>
  );
}

const RARITY_ORDER = [
  "",
  t("未知"),
  t("普通"),
  t("稀有"),
  t("史诗"),
  t("传说"),
  t("神话"),
];
const RARITY_COLORS: Record<string, string> = {
  稀有: "#a3d5ff",
  史诗: "#d0bcff",
  传说: "#f3d399",
  神话: "#ffb1d6",
};

const ArtifactLocation = styled.div`
  min-width: 108px;

  button {
    display: grid;
    justify-items: start;
    gap: 2px;
  }
`;

export const RevealedPlanetsPanel = memo(function RevealedPlanetsPanel({
  planets,
  onClose,
}: {
  planets: RevealedCoords[];
  onClose: () => void;
}) {
  const uiManager = useUIManager();
  const game = uiManager.getGameManager();
  const [, refresh] = useReducer((revision: number) => revision + 1, 0);
  const rows = useMemo(
    () =>
      [...planets].sort((left, right) => left.x - right.x || left.y - right.y),
    [planets],
  );

  useEffect(() => {
    const ids = new Set(planets.map(({ hash }) => hash));
    const subscription = game
      .getGameObjects()
      .planetUpdated$.subscribe((id) => {
        if (ids.has(id)) refresh();
      });
    return subscription.unsubscribe;
  }, [game, planets]);

  return (
    <GameListPanel
      title={t("已公开星球")}
      count={t("{0} 颗", rows.length)}
      width={810}
      onClose={onClose}
    >
      {rows.length === 0 ? (
        <ListEmpty>{t("暂无链上公开的星球")}</ListEmpty>
      ) : (
        <ListTable $minWidth={640}>
          <table>
            <thead>
              <tr>
                <th scope="col">{t("星球")}</th>
                <th scope="col">{t("坐标")}</th>
                <th scope="col">{t("类型")}</th>
                <th scope="col">{t("等级")}</th>
                <th scope="col">Rank</th>
                <th scope="col">{t("占领者")}</th>
                <th scope="col">{t("揭示者")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ hash, x, y, revealer }) => {
                const planet =
                  game.getStalePlanetWithId(hash) ??
                  game.getContractAPI().getPlanetById(hash);
                const owner = planet?.owner;
                let ownerName = "—";
                if (owner) {
                  ownerName =
                    owner === EMPTY_ADDRESS
                      ? t("未占领")
                      : displayPlayerName(owner, game.getPlayer(owner)?.name);
                }
                return (
                  <tr key={hash}>
                    <td>
                      <Identity>{getPlanetNameHash(hash)}</Identity>
                    </td>
                    <td>
                      <ListButton
                        type="button"
                        onClick={() => uiManager.centerCoords({ x, y })}
                      >
                        ({x}, {y})
                      </ListButton>
                    </td>
                    <td>
                      {planet ? (
                        <Tag $color={PLANET_COLORS[planet.planetType]}>
                          {PLANET_TYPE_NAME[planet.planetType] ?? t("未知")}
                        </Tag>
                      ) : (
                        <Muted>—</Muted>
                      )}
                    </td>
                    <td>{planet?.planetLevel ?? "—"}</td>
                    <td>{planet ? getPlanetRank(planet) : "—"}</td>
                    <td>
                      <Muted title={owner}>{ownerName}</Muted>
                    </td>
                    <td>
                      <Muted title={revealer}>{shortAddress(revealer)}</Muted>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </ListTable>
      )}
    </GameListPanel>
  );
});

/** 和占领星球同一块弹窗。点位置时，镜头移到放着这件神器的星球。 */
export function OwnedArtifactsPanel({
  artifacts,
  ended,
  checking,
  failed,
  retry,
  onClose,
}: {
  artifacts: FinalArtifactLine[];
  ended: boolean;
  checking: boolean;
  failed?: boolean;
  retry: () => void;
  onClose: () => void;
}) {
  const uiManager = useUIManager();
  const {
    network: { publicClient, worldAddress },
  } = useMUD();
  const account = uiManager.getAccount();
  const [tab, setTab] = useState<"game" | "wallet" | "gallery" | "tutorials">(
    "game",
  );
  const chainId = publicClient.chain?.id;
  const rows = artifacts
    .filter((line) => !account || line.place !== t("在钱包"))
    .map((line) => {
      const artifact = uiManager.getArtifactWithId(line.id as ArtifactId);
      const body = line.planetId
        ? uiManager.getPlanetWithId(line.planetId as LocationId)
        : undefined;
      const planet = isLocatable(body) ? body : undefined;
      return { line, artifact, planet };
    });

  let empty = <ListEmpty>{t("暂无拥有的神器")}</ListEmpty>;
  if (checking) empty = <ListEmpty>{t("核对中…")}</ListEmpty>;
  if (failed)
    empty = (
      <ListEmpty>
        {t("无法核对神器归属")}{" "}
        <ListButton type="button" onClick={retry}>
          {t("请重试")}
        </ListButton>
      </ListEmpty>
    );

  return (
    <GameListPanel
      title={t("拥有神器")}
      toolbar={
        <ArtifactTabs>
          {account && (
            <>
              {(
                [
                  ["game", t("游戏内")],
                  ["wallet", t("钱包 NFT")],
                  ["gallery", t("图鉴")],
                ] as const
              ).map(([value, label]) => (
                <ArtifactTab
                  key={value}
                  type="button"
                  aria-pressed={tab === value}
                  onClick={() => setTab(value)}
                >
                  {label}
                </ArtifactTab>
              ))}
              <ListButton
                as="a"
                target="_blank"
                rel="noopener noreferrer"
                href={`/market#${account}`}
              >
                {t("购买")} ↗
              </ListButton>
              <ListButton
                as="a"
                target="_blank"
                rel="noopener noreferrer"
                href={`/market/sell#${account}`}
              >
                {t("出售")} ↗
              </ListButton>
            </>
          )}
          <ArtifactTab
            type="button"
            aria-pressed={tab === "tutorials"}
            onClick={() => setTab("tutorials")}
          >
            {t("如何使用")}
          </ArtifactTab>
        </ArtifactTabs>
      }
      count={tab === "game" ? t("{0} 件", rows.length) : undefined}
      width={920}
      onClose={onClose}
    >
      {tab === "tutorials" ? (
        <ArtifactTutorials>
          <TutorialVideoGrid items={artifactTutorials} />
        </ArtifactTutorials>
      ) : tab === "gallery" ? (
        <ArtifactGallery />
      ) : account && tab === "wallet" ? (
        <ArtifactInventory
          key={[worldAddress, account].join(":")}
          owner={getAddress(account)}
        />
      ) : checking || failed || rows.length === 0 ? (
        empty
      ) : (
        <ListTable $minWidth={600}>
          <SortableTable
            rows={rows}
            getRowKey={({ line }) => line.id}
            headers={[t("神器"), t("稀有度"), t("所在位置"), t("操作")]}
            columns={[
              ({ line, artifact }) => (
                <Identity>
                  {artifact &&
                    artifact.artifactType >= MIN_ARTIFACT_TYPE &&
                    artifact.artifactType <= MAX_ARTIFACT_TYPE && (
                      <Thumbnail aria-hidden="true">
                        <ArtifactImage artifact={artifact} size={24} />
                      </Thumbnail>
                    )}
                  <span>
                    {line.name}
                    <ArtifactHelp artifactIndex={artifact?.artifactIndex} />
                  </span>
                </Identity>
              ),
              ({ line }) => (
                <Tag $color={RARITY_COLORS[line.rarity]}>
                  {line.rarity || t("未知")}
                </Tag>
              ),
              ({ line, planet }) =>
                planet ? (
                  <ArtifactLocation>
                    <PlanetLink planet={planet}>
                      <span>{getPlanetName(planet)}</span>
                      <Coordinates>{line.place}</Coordinates>
                    </PlanetLink>
                  </ArtifactLocation>
                ) : (
                  <Muted>{line.place}</Muted>
                ),
              ({ line, planet, artifact }) => {
                if (ended) {
                  if (!line.claimable || !account || !chainId)
                    return <Muted>{line.place}</Muted>;
                  return (
                    <OrderButton
                      button={ListButton}
                      action={
                        localGame
                          ? artifactActionKey("claim", line.id)
                          : undefined
                      }
                      type="button"
                      onClick={() =>
                        void submitArtifactAction(
                          "claim",
                          chainId,
                          worldAddress,
                          account,
                          line,
                          t("神器取回指令已复制"),
                        )
                      }
                    >
                      {localGame ? t("取回 NFT") : t("复制取回指令")}
                    </OrderButton>
                  );
                }
                if (line.place === t("在钱包"))
                  return <Muted>{t("放回星球后可使用")}</Muted>;
                if (!planet) return <Muted>{t("星球坐标未知")}</Muted>;
                if (!artifact) return <Muted>{t("神器待同步")}</Muted>;
                return (
                  <>
                    <ArtifactUseActions planet={planet} artifact={artifact} />
                    {planet.planetType === PlanetType.TRADING_POST &&
                      account &&
                      chainId &&
                      planet.owner === account && (
                        <OrderButton
                          button={ListButton}
                          action={
                            localGame
                              ? artifactActionKey("withdraw", line.id)
                              : undefined
                          }
                          disabled={
                            planet.planetLevel <= artifact.rarity ||
                            artifact.status !== 0
                          }
                          title={t("仅限待用神器，裂隙等级须高于稀有度")}
                          onClick={() =>
                            void submitArtifactAction(
                              "withdraw",
                              chainId,
                              worldAddress,
                              account,
                              line,
                              t("指令已复制，请交给主钱包执行"),
                            )
                          }
                        >
                          {t("取出 NFT")}
                        </OrderButton>
                      )}
                  </>
                );
              },
            ]}
            sortFunctions={[
              (left, right) => left.line.name.localeCompare(right.line.name),
              (left, right) =>
                RARITY_ORDER.indexOf(right.line.rarity) -
                RARITY_ORDER.indexOf(left.line.rarity),
              (left, right) => left.line.place.localeCompare(right.line.place),
              () => 0,
            ]}
            alignments={["l", "l", "l", "l"]}
            sortable={[true, true, true, false]}
          />
        </ListTable>
      )}
    </GameListPanel>
  );
}
