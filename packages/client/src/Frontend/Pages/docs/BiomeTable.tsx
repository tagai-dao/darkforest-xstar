import { Biome, MaterialType, SpaceType } from "@df/types";
import { t } from "@frontend/i18n/locale";
import { useEffect, useState } from "react";
import styled from "styled-components";

import { getMaterialColor } from "../../Utils/materialColor";
import {
  renderBiomeCatalog,
  TYPE_SHOTS,
  type TypeShot,
  type TypeShotKey,
} from "./biomeShots";
import { DocTable, DocTableFrame, DocTerm } from "./DocTable";

type MaterialCell = {
  id: MaterialType;
  name: string;
  multiplier: string;
};

type BiomeRow = {
  biome: Biome;
  name: string;
  materials: MaterialCell[];
};

type SpaceGroup = {
  space: string;
  spaceType: SpaceType;
  // 这个空间的权重表里出现过的类型。0 级全是行星，这里按 1 级及以上合并。
  types: TypeShotKey[];
  // 相对星云。同一空间里的生态共用这些数字。
  stats: string[];
  // 这个空间的铸造厂能发现的神器。四种等概率，不看生态。
  artifacts: string[];
  biomes: BiomeRow[];
};

// 合约按稀有度的概率表抽类型，每一档都是这四项各 1024。
const FOUNDRY_ARTIFACTS = [
  t("粉红炸弹"),
  t("布隆过滤器"),
  t("虫洞"),
  t("加农炮"),
];

const ALL_TYPES: TypeShotKey[] = TYPE_SHOTS.map((type) => type.key);

const GROUPS: SpaceGroup[] = [
  {
    space: t("星云"),
    spaceType: SpaceType.NEBULA,
    types: ["planet", "mine", "rip", "quasar"],
    stats: [t("等级上限 4"), t("升级合计 3"), t("没有铸造厂")],
    artifacts: [t("没有铸造厂")],
    biomes: [
      {
        biome: Biome.OCEAN,
        name: t("Ocean 海洋"),
        materials: [
          {
            id: MaterialType.WATER_CRYSTALS,
            name: t("水晶体"),
            multiplier: "105",
          },
        ],
      },
      {
        biome: Biome.FOREST,
        name: t("Forest 森林"),
        materials: [
          { id: MaterialType.LIVING_WOOD, name: t("活木"), multiplier: "110" },
        ],
      },
      {
        biome: Biome.GRASSLAND,
        name: t("Grassland 草原"),
        materials: [
          { id: MaterialType.WINDSTEEL, name: t("风钢"), multiplier: "120" },
        ],
      },
    ],
  },
  {
    space: t("太空"),
    spaceType: SpaceType.SPACE,
    types: ALL_TYPES,
    stats: [
      t("等级上限 5"),
      t("升级合计 4"),
      t("射程、速度 125%"),
      t("上限、成长 125%"),
      t("防御 50%"),
      t("初始能量 400%"),
    ],
    artifacts: FOUNDRY_ARTIFACTS,
    biomes: [
      {
        biome: Biome.TUNDRA,
        name: t("Tundra 苔原"),
        materials: [
          { id: MaterialType.AURORIUM, name: t("极光金"), multiplier: "130" },
        ],
      },
      {
        biome: Biome.SWAMP,
        name: t("Swamp 沼泽"),
        materials: [
          { id: MaterialType.MYCELIUM, name: t("菌胶"), multiplier: "150" },
        ],
      },
      {
        biome: Biome.DESERT,
        name: t("Desert 沙漠"),
        materials: [
          { id: MaterialType.SANDGLASS, name: t("沙玻璃"), multiplier: "180" },
        ],
      },
    ],
  },
  {
    space: t("深空"),
    spaceType: SpaceType.DEEP_SPACE,
    types: ALL_TYPES,
    stats: [
      t("等级上限 9"),
      t("升级合计 5"),
      t("射程、速度 150%"),
      t("上限、成长 150%"),
      t("防御 25%"),
      t("初始能量 1000%"),
    ],
    artifacts: FOUNDRY_ARTIFACTS,
    biomes: [
      {
        biome: Biome.ICE,
        name: t("Ice 冰原"),
        materials: [
          { id: MaterialType.CRYOSTONE, name: t("冰晶石"), multiplier: "200" },
        ],
      },
      {
        biome: Biome.WASTELAND,
        name: t("Wasteland 荒原"),
        materials: [
          { id: MaterialType.SCRAPIUM, name: t("废金"), multiplier: "250" },
        ],
      },
      {
        biome: Biome.LAVA,
        name: t("Lava 熔岩"),
        materials: [
          { id: MaterialType.PYROSTEEL, name: t("火钢"), multiplier: "300" },
        ],
      },
    ],
  },
  {
    space: t("死空"),
    spaceType: SpaceType.DEAD_SPACE,
    types: ALL_TYPES,
    stats: [
      t("等级上限 9"),
      t("升级合计 5"),
      t("射程、速度 200%"),
      t("上限、成长 200%"),
      t("防御 15%"),
      t("初始能量 2000%"),
    ],
    artifacts: FOUNDRY_ARTIFACTS,
    biomes: [
      {
        biome: Biome.CORRUPTED,
        name: t("Corrupted 腐化"),
        materials: [
          { id: MaterialType.BLACKALLOY, name: t("黑合金"), multiplier: "400" },
          {
            id: MaterialType.CORRUPTED_CRYSTAL,
            name: t("腐化水晶"),
            multiplier: "600",
          },
        ],
      },
    ],
  },
];

// 星云单独一格。后面三个空间出的神器相同，合成一格。
const FOUNDRY_ROW_SPAN = GROUPS.slice(1).reduce(
  (count, group) => count + group.biomes.length,
  0,
);

const Figure = styled.figure`
  margin: 0 0 18px;
  container-type: inline-size;
`;

const ScrollHint = styled.div`
  color: var(--doc-muted);
  font-size: 13px;
  text-align: right;
  margin-bottom: -8px;
`;

const CatalogTable = styled(DocTable)`
  min-width: 940px;

  td,
  tbody th {
    vertical-align: middle;
  }

  [rowspan] {
    border-left: 1px solid var(--doc-border);
  }

  th:first-child {
    position: sticky;
    left: 0;
    width: 104px;
    min-width: 104px;
    word-break: keep-all;
    overflow-wrap: normal;
    box-shadow: 1px 0 var(--doc-border);
  }

  tbody th {
    background: var(--doc-panel);
  }
  tbody tr:nth-child(even) th,
  tbody tr:hover th {
    background: inherit;
  }
`;

const Stats = styled.div`
  color: var(--doc-text);
  font-size: 13px;
  line-height: 1.55;
`;

const Shots = styled.div`
  display: flex;
  gap: 4px;
  align-items: flex-start;
`;

const Shot = styled.figure`
  margin: 0;
  width: 52px;
  flex: 0 0 52px;
`;

const PlanetShot = styled.img`
  display: block;
  width: 52px;
  height: 52px;
  border-radius: 6px;
  background: #070b0c;
`;

const ShotLabel = styled.figcaption`
  margin-top: 2px;
  color: var(--doc-muted);
  font-size: 10px;
  line-height: 1.2;
  text-align: center;
`;

const Caption = styled.figcaption`
  margin-top: 8px;
  color: var(--doc-muted);
  font-size: 13px;
  line-height: 1.5;
`;

export function BiomeTable() {
  const [shots, setShots] = useState<Record<number, TypeShot>>({});
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const rendered = renderBiomeCatalog(
        GROUPS.flatMap((group) =>
          group.biomes.map((row) => ({
            biome: row.biome,
            spaceType: group.spaceType,
          })),
        ),
      );
      setShots(rendered.shots);
      setError(rendered.error);
    } catch (renderError) {
      setError(
        renderError instanceof Error
          ? renderError.message
          : t("画面没有画出来"),
      );
    }
  }, []);

  return (
    <Figure>
      <ScrollHint className="catalog-scroll-hint">
        {t("左右滑动查看完整对照表 ↔")}
      </ScrollHint>
      <DocTableFrame
        tabIndex={0}
        role="region"
        aria-label={t("空间与生态对照表")}
      >
        <CatalogTable>
          <thead>
            <tr>
              <th scope="col">{t("生态")}</th>
              <th scope="col">{t("画面")}</th>
              <th scope="col">{t("空间")}</th>
              <th scope="col">{t("空间属性")}</th>
              <th scope="col">{t("铸造厂神器")}</th>
              <th scope="col">{t("小行星带材料")}</th>
            </tr>
          </thead>
          <tbody>
            {GROUPS.map((group, groupIndex) =>
              group.biomes.map((row, index) => {
                const showArtifacts =
                  (groupIndex === 0 && index === 0) ||
                  (groupIndex === 1 && index === 0);
                const artifactSpan =
                  groupIndex === 0 ? group.biomes.length : FOUNDRY_ROW_SPAN;
                return (
                  <tr key={row.biome}>
                    <th scope="row">{row.name}</th>
                    <td>
                      <Shots>
                        {TYPE_SHOTS.filter((type) =>
                          group.types.includes(type.key),
                        ).map((type) => {
                          const src = shots[row.biome]?.[type.key];
                          return (
                            <Shot key={type.key}>
                              {src ? (
                                <PlanetShot
                                  src={src}
                                  alt={`${row.name} ${type.label}`}
                                />
                              ) : (
                                <PlanetShot
                                  as="div"
                                  role="img"
                                  aria-label={`${row.name} ${type.label}`}
                                />
                              )}
                              <ShotLabel>{type.label}</ShotLabel>
                            </Shot>
                          );
                        })}
                      </Shots>
                    </td>
                    {index === 0 && (
                      <td rowSpan={group.biomes.length}>{group.space}</td>
                    )}
                    {index === 0 && (
                      <td rowSpan={group.biomes.length}>
                        <Stats>
                          {group.stats.map((stat) => (
                            <div key={stat}>{stat}</div>
                          ))}
                        </Stats>
                      </td>
                    )}
                    {showArtifacts && (
                      <td rowSpan={artifactSpan}>
                        <Stats>
                          {group.artifacts.map((artifact) => (
                            <div key={artifact}>{artifact}</div>
                          ))}
                        </Stats>
                      </td>
                    )}
                    <td>
                      {row.materials.map((material) => (
                        <div key={material.id}>
                          <DocTerm $color={getMaterialColor(material.id)}>
                            {material.name} {material.multiplier}%
                          </DocTerm>
                        </div>
                      ))}
                    </td>
                  </tr>
                );
              }),
            )}
          </tbody>
        </CatalogTable>
      </DocTableFrame>
      <Caption>
        {t("四种神器的发现概率相同。生态决定神器标记，铸造厂等级影响稀有度。")}
        {error && <div>{error}</div>}
      </Caption>
    </Figure>
  );
}
