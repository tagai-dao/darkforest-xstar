import { artifactActionKey } from "@backend/BrowserWallet/assetWalletActions";
import { localGame } from "@backend/BrowserWallet/tagai";
import {
  type Offer,
  PAGE_SIZE,
  readMarket,
} from "@backend/GameLogic/artifactMarket";
import { isLocatable } from "@df/gamelogic";
import { PlanetType } from "@df/types";
import { OrderButton } from "@frontend/Components/OrderSpinner";
import { t } from "@frontend/i18n/locale";
import { useMUD } from "@mud/MUDContext";
import { type ReactNode, useEffect, useState } from "react";
import styled from "styled-components";
import { type Address, getAddress } from "viem";

import { useUIManager } from "../Utils/AppHooks";
import { artifactNftImage } from "../Utils/artifactNftImage";
import { artifactCardStyle, cardGap, cardWidth } from "./artifactCardStyle";
import { submitArtifactAction } from "./artifactOrders";
import { ListButton, ListEmpty } from "./GameListPanel";
import { ownedArtifactName, ownedArtifactRarity } from "./ownedArtifacts";

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, min(100%, ${cardWidth}px));
  justify-content: start;
  gap: ${cardGap}px;
  padding: 12px;
  article {
    ${artifactCardStyle}
  }
  button {
    white-space: normal;
  }
  input,
  select {
    background: #0b1323;
    color: #ddf1ff;
    border: 1px solid #435c78;
    border-radius: 6px;
    padding: 7px;
    min-width: 0;
  }
`;
const Bar = styled.div`
  padding: 10px 14px;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  color: #b7cee6;
`;
export type Snapshot = Awaited<ReturnType<typeof readMarket>>;
function DepositCard({
  row,
  owner,
  ended,
  timestamp,
  refresh,
}: {
  row: Offer;
  owner: Address;
  ended: boolean;
  timestamp: bigint;
  refresh: () => void;
}) {
  const ui = useUIManager();
  const {
    network: { worldAddress, publicClient },
  } = useMUD();
  const [rip, setRip] = useState("");
  const chain = publicClient.chain?.id;
  const rips =
    !row.seller && !ended
      ? ui
          .getAllOwnedPlanets()
          .filter(
            (p) =>
              p.owner.toLowerCase() === owner.toLowerCase() &&
              p.planetType === PlanetType.TRADING_POST &&
              p.planetLevel > row.rarity &&
              !p.destroyed,
          )
      : [];
  return (
    <article>
      <img
        alt={ownedArtifactName(row.index, 0)}
        src={artifactNftImage(row.index, row.rarity)}
      />
      <strong>
        {ownedArtifactRarity(row.rarity)} · {ownedArtifactName(row.index, 0)}
      </strong>
      <small>
        #{String(row.id)}{" "}
        {row.seller && (
          <span title={row.seller}>
            {" "}
            · {row.seller.slice(0, 6)}…{row.seller.slice(-4)}
          </span>
        )}
      </small>
      {ended ? (
        <small>{t("赛季已结束，仅供收藏")}</small>
      ) : (
        <small>
          {t("可回存时间")}{" "}
          {new Date(Number(row.available) * 1000).toLocaleString()}
        </small>
      )}
      {!ended && (
        <>
          <select value={rip} onChange={(e) => setRip(e.target.value)}>
            <option value="">
              {t("选择时空裂隙")} ≥ Lv.{row.rarity + 1}
            </option>
            {rips.map((p) => (
              <option key={p.locationId} value={p.locationId}>
                Lv.{p.planetLevel} ·{" "}
                {isLocatable(p)
                  ? [p.location.coords.x, p.location.coords.y].join(", ")
                  : p.locationId.slice(-8)}
              </option>
            ))}
          </select>
          <OrderButton
            button={ListButton}
            action={
              localGame ? artifactActionKey("deposit", row.id) : undefined
            }
            disabled={!rip || !chain || row.available > timestamp}
            onClick={() =>
              chain &&
              void submitArtifactAction(
                "deposit",
                chain,
                worldAddress,
                owner,
                {
                  id: row.id.toString(16),
                  planetId: rip,
                },
                t("指令已复制，请交给主钱包执行"),
                refresh,
              )
            }
          >
            {t("存入时空裂隙")}
          </OrderButton>
        </>
      )}
    </article>
  );
}
export function ArtifactInventory({ owner }: { owner: Address }) {
  return (
    <ArtifactRows
      owner={owner}
      inventory
      renderCard={(row, data, refresh) => (
        <DepositCard
          key={String(row.id)}
          owner={owner}
          row={row}
          ended={data.ended}
          timestamp={data.timestamp}
          refresh={refresh}
        />
      )}
    />
  );
}

export function ArtifactRows({
  owner,
  inventory,
  renderCard,
  empty,
}: {
  owner: Address;
  inventory: boolean;
  renderCard: (row: Offer, data: Snapshot, refresh: () => void) => ReactNode;
  empty?: ReactNode;
}) {
  const {
    network: { worldAddress, publicClient },
  } = useMUD();
  const [data, setData] = useState<Snapshot>();
  const [error, setError] = useState(false);
  const [page, setPage] = useState(0);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let alive = true;
    setError(false);
    setData(undefined);
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const next = await readMarket(
          publicClient,
          getAddress(worldAddress),
          owner,
          inventory,
          page,
        );
        if (!alive) return;
        setError(false);
        if (!next.rows.length && page > 0) setPage(0);
        else setData(next);
      } catch {
        if (alive) {
          setData(undefined);
          setError(true);
        }
      } finally {
        if (alive) timer = setTimeout(load, 30000);
      }
    }
    void load();
    return () => {
      clearTimeout(timer);
      alive = false;
    };
  }, [publicClient, worldAddress, owner, inventory, page, refresh]);
  return (
    <>
      <Bar>
        {data && <span>{t("{0} 件", data.count)}</span>}
        {data && empty && (
          <span>
            {t(
              "当前销毁 {0}% · 卖家实收 {1}%",
              data.burnBps / 100,
              (10000 - data.burnBps) / 100,
            )}
          </span>
        )}
        <ListButton onClick={() => setRefresh((x) => x + 1)}>
          {t("刷新")}
        </ListButton>
        {page > 0 && (
          <ListButton onClick={() => setPage(page - 1)}>
            {t("上一页")}
          </ListButton>
        )}
        {data && data.count > (page + 1) * PAGE_SIZE && (
          <ListButton onClick={() => setPage(page + 1)}>
            {t("下一页")}
          </ListButton>
        )}
      </Bar>
      {error ? (
        <ListEmpty>{t("无法核对本局市场，请刷新重试")}</ListEmpty>
      ) : !data ? (
        <ListEmpty>{t("核对中…")}</ListEmpty>
      ) : !data.rows.length ? (
        (empty ?? <ListEmpty>{t("主钱包暂无本局神器 NFT")}</ListEmpty>)
      ) : (
        <Grid>
          {data.rows.map((row) =>
            renderCard(row, data, () => setRefresh((revision) => revision + 1)),
          )}
        </Grid>
      )}
    </>
  );
}

export function ArtifactGallery() {
  return (
    <Grid>
      {[1, 2, 3, 4, 5].flatMap((rarity) =>
        [1, 4, 5, 6].map((index) => {
          const url = artifactNftImage(index, rarity);
          const label =
            ownedArtifactRarity(rarity) + " · " + ownedArtifactName(index, 0);
          return (
            <article key={url}>
              <a href={url} target="_blank" rel="noreferrer">
                <img loading="lazy" alt={label} src={url} />
              </a>
              <b
                style={{
                  color: [
                    "",
                    "#d7e1ee",
                    "#6ec5ff",
                    "#cf9dff",
                    "#ffce66",
                    "#ff9cca",
                  ][rarity],
                }}
              >
                {label}
              </b>
              <small>
                {t("回存冷却")} {[0, 5, 15, 30, 60, 120][rarity]} {t("分钟")} ·{" "}
                {t("时空裂隙")} ≥ Lv.{rarity + 1}
              </small>
            </article>
          );
        }),
      )}
    </Grid>
  );
}
