import { tradeArtifactWithMainWallet } from "@backend/BrowserWallet/assetWalletActions";
import { describeOrderError } from "@backend/BrowserWallet/orderFailure";
import { identity, localGame } from "@backend/BrowserWallet/tagai";
import { marketSplit, type Offer } from "@backend/GameLogic/artifactMarket";
import { copyText } from "@backend/GameLogic/moveOrder";
import { t } from "@frontend/i18n/locale";
import { useMUD } from "@mud/MUDContext";
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import styled from "styled-components";
import {
  type Address,
  formatEther,
  getAddress,
  isAddress,
  parseEther,
  zeroAddress,
} from "viem";

import {
  ArtifactGallery,
  ArtifactRows,
  type Snapshot,
} from "../Components/ArtifactMarket";
import { DFPMark } from "../Components/DFPMark";
import { ListButton, ListEmpty } from "../Components/GameListPanel";
import { OrderSpinner } from "../Components/OrderSpinner";
import {
  ownedArtifactName,
  ownedArtifactRarity,
} from "../Components/ownedArtifacts";
import { artifactNftImage } from "../Utils/artifactNftImage";
import { usePendingOrder } from "../Utils/useBrowserMode";
import { marketAction, marketOrder } from "./marketOrder";

const Page = styled.main`
  position: fixed;
  inset: 0;
  overflow: auto;
  color: #e7edff;
  background:
    linear-gradient(180deg, #060923a6, #070b21 580px),
    url("/cosmos-2048.webp") center top/cover;
  font:
    14px/1.55 system-ui,
    sans-serif;
  > div {
    max-width: 1180px;
    margin: auto;
    padding: 20px clamp(15px, 4vw, 54px) 64px;
  }
  a {
    text-decoration: none;
    color: inherit;
  }
  header,
  nav,
  .account,
  .switch {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }
  header {
    justify-content: space-between;
  }
  header a {
    display: flex;
    align-items: center;
    gap: 16px;
    font-weight: 650;
  }
  svg {
    width: 86px;
    color: #89fae0;
  }
  .hero {
    position: relative;
    isolation: isolate;
    margin: 28px 0 20px;
    padding: 34px clamp(18px, 4vw, 42px);
    border: 1px solid #6771ab80;
    border-radius: 22px;
    overflow: hidden;
    background: linear-gradient(110deg, #1c234e, #0d1231);
  }
  .hero img {
    position: absolute;
    right: 0;
    top: 0;
    height: 100%;
    width: 47%;
    object-fit: cover;
    object-position: center 38%;
    mask-image: linear-gradient(90deg, transparent, #000 55%);
    z-index: -1;
  }
  h1 {
    font-size: clamp(30px, 4.2vw, 48px);
    font-weight: 800;
    line-height: 1.2;
    margin: 9px 0 14px;
  }
  .hero p {
    margin: 0;
    max-width: 58%;
    color: #c5d3ef;
  }
  .hero b {
    color: #8bf6dd;
    font: 600 12px monospace;
    letter-spacing: 0.13em;
  }
  nav {
    justify-content: space-between;
    margin: 16px 0;
  }
  .switch {
    gap: 4px;
    background: #101835;
    padding: 4px;
    border-radius: 12px;
  }
  .switch a {
    color: #b1bfde;
    padding: 8px 16px;
    border-radius: 9px;
    font-weight: 650;
  }
  .switch a[aria-current] {
    color: #0a2530;
    background: #84f1dc;
  }
  .account {
    color: #afc3e5;
    max-width: 100%;
    gap: 7px;
  }
  .account input {
    min-width: 0;
    flex: 1;
    width: min(330px, 60vw);
    border: 1px solid #46577a;
    border-radius: 9px;
    padding: 8px 10px;
    color: white;
    background: #070d23;
    font: 13px monospace;
  }
  .account code {
    font-size: 13px;
    color: #9ff4de;
  }
  section {
    border: 1px solid #45558285;
    border-radius: 16px;
    padding: 6px;
    background: #0c142de8;
  }
  article {
    font-variant-numeric: tabular-nums;
  }
  article button {
    margin-top: auto;
    padding: 8px;
  }
  .empty {
    text-align: center;
    padding: 14px 12px 36px;
    color: #b9c7e1;
  }
  .empty h2 {
    font-size: 19px;
    color: #eef4ff;
    margin-bottom: 6px;
  }
  .empty a {
    color: #8af5df;
    display: inline-block;
    margin-top: 15px;
  }
  .samples {
    display: flex;
    justify-content: center;
    gap: 10px;
    margin: 18px 0 6px;
  }
  .samples img {
    width: min(22vw, 112px);
    border-radius: 14px;
    border: 1px solid #53698a;
  }
  [role="status"] {
    color: #8af5df;
    overflow-wrap: anywhere;
    padding: 10px;
  }
  textarea {
    width: 100%;
    height: 110px;
    background: #081429;
    color: white;
  }
  @media (max-width: 620px) {
    .hero {
      margin-top: 18px;
      padding: 22px 16px;
    }
    .hero img {
      opacity: 0.55;
      width: 58%;
    }
    .hero p {
      max-width: 73%;
      font-size: 13px;
    }
    .switch a {
      padding: 7px 12px;
    }
    .account {
      width: 100%;
    }
  }
`;

function Trade({
  row,
  data,
  owner,
  refresh,
}: {
  row: Offer;
  data: Snapshot;
  owner: Address;
  refresh: () => void;
}) {
  const {
    network: { publicClient, worldAddress },
  } = useMUD();
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [manual, setManual] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = usePendingOrder();
  const price =
    row.price ??
    (/^\d{1,58}(\.\d{1,16})?$/.test(amount) ? parseEther(amount) : 0n);
  const { burn, proceeds } = marketSplit(price, data.burnBps);
  const action = marketAction(row, owner);
  const copyOrder = async () => {
    const chain = publicClient.chain?.id;
    if (!chain || !price || owner === zeroAddress) return;
    if (localGame) {
      if (busy) return;
      setBusy(true);
      setMessage("");
      try {
        await tradeArtifactWithMainWallet({
          action,
          player: owner,
          world: worldAddress,
          market: data.market,
          nft: data.nft,
          token: data.token,
          id: row.id,
          seller: row.seller,
          nonce: row.nonce,
          price,
          burnBps: data.burnBps,
        });
        refresh();
      } catch (error) {
        setMessage(
          describeOrderError(
            error instanceof Error ? error : Error(String(error)),
          ),
        );
      } finally {
        setBusy(false);
      }
      return;
    }
    const order = marketOrder(chain, worldAddress, owner, data, row, price);
    const copied = await copyText(order);
    setMessage(
      copied
        ? t("交易已复制，请发给 Agent 通过主钱包执行")
        : t("请手动复制指令"),
    );
    setManual(copied ? "" : order);
  };
  const name =
    ownedArtifactRarity(row.rarity) + " · " + ownedArtifactName(row.index, 0);
  return (
    <article>
      <img src={artifactNftImage(row.index, row.rarity)} alt={name} />
      <strong>{name}</strong>
      <small>
        #{String(row.id)}{" "}
        {row.seller && (
          <span title={row.seller}>
            {" "}
            · {row.seller.slice(0, 6)}…{row.seller.slice(-4)}
          </span>
        )}
      </small>
      <small>
        {data.ended
          ? t("赛季已结束，仅供收藏")
          : row.available > data.timestamp
            ? t("可回存时间") +
              " " +
              new Date(Number(row.available) * 1000).toLocaleString()
            : t("可存入时空裂隙")}
      </small>
      {row.seller ? (
        <>
          <b>{formatEther(price)} AIPRO</b>
          <small>
            {t("预计实收")} {formatEther(proceeds)} · {t("销毁")}{" "}
            {formatEther(burn)} AIPRO
          </small>
        </>
      ) : (
        <>
          <input
            aria-label={t("售价（AIPRO）")}
            placeholder={t("售价（AIPRO）")}
            inputMode="decimal"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setManual("");
              setMessage("");
            }}
          />
          <small>
            {price > 0n ? (
              <>
                {t("预计实收")} {formatEther(proceeds)} · {t("销毁")}{" "}
                {formatEther(burn)} AIPRO
              </>
            ) : (
              t("正数，最多 16 位小数")
            )}
          </small>
        </>
      )}
      <ListButton
        disabled={
          busy ||
          (localGame && !!pending) ||
          !price ||
          owner === zeroAddress ||
          (localGame &&
            owner.toLowerCase() !== identity()?.address.toLowerCase())
        }
        onClick={() => void copyOrder()}
        aria-busy={busy}
      >
        {!localGame && <>{t("复制交易")} · </>}
        {busy ? (
          <OrderSpinner />
        ) : action === "list" ? (
          t("挂单出售")
        ) : action === "cancel" ? (
          t("撤单取回")
        ) : (
          t("购买")
        )}
      </ListButton>
      {message && <div role="status">{message}</div>}
      {manual && (
        <textarea readOnly value={manual} onFocus={(e) => e.target.select()} />
      )}
    </article>
  );
}

export function ArtifactMarketPage() {
  const { pathname, hash } = useLocation();
  const [value, setValue] = useState(() =>
    isAddress(hash.slice(1))
      ? hash.slice(1)
      : localGame
        ? (identity()?.address ?? "")
        : "",
  );
  const owner = isAddress(value) ? getAddress(value) : zeroAddress;
  const selling = pathname === "/market/sell";
  const gallery = pathname === "/market/gallery";
  const empty = (
    <div className="empty">
      <h2>{selling ? t("主钱包暂无本局神器 NFT") : t("暂无挂单")}</h2>
      {selling
        ? t("请先在游戏中的时空裂隙取出神器。")
        : t("有玩家挂单后，商品会显示在这里。")}
      <div className="samples">
        {[
          [1, 3],
          [4, 4],
          [5, 2],
        ].map(([index, rarity]) => (
          <img
            key={`${index}-${rarity}`}
            alt=""
            src={artifactNftImage(index, rarity)}
          />
        ))}
      </div>
      <Link to={"/market/gallery" + hash}>{t("查看神器图鉴")} →</Link>
    </div>
  );
  return (
    <Page>
      <div>
        <header>
          <Link to="/">
            <DFPMark />
            {t("返回首页")}
          </Link>
          <Link to="/docs/overview">{t("游戏文档")} ↗</Link>
        </header>
        <div className="hero">
          <img src={artifactNftImage(6, 5)} alt="" />
          <b>DARK FOREST PUNK</b>
          <h1>{t("神器市场")}</h1>
          <p>
            {t(
              "使用 AIPRO 交易本局神器。所有挂单按成交时的销毁比例结算，成交前可随时撤单。",
            )}
          </p>
        </div>
        <nav>
          <div className="switch">
            {[
              ["/market", t("购买")],
              ["/market/sell", t("出售")],
              ["/market/gallery", t("图鉴")],
            ].map(([path, label]) => (
              <Link
                key={path}
                aria-current={pathname === path ? "page" : undefined}
                to={path + hash}
              >
                {label}
              </Link>
            ))}
          </div>
          {!gallery && (
            <label className="account">
              {t("主钱包地址")}
              <input
                autoComplete="off"
                spellCheck={false}
                placeholder="0x…"
                value={value}
                onChange={(e) => setValue(e.target.value.trim())}
              />
            </label>
          )}
        </nav>
        <section>
          {!gallery && owner === zeroAddress && (
            <ListEmpty>
              {value
                ? t("请输入有效的主钱包地址")
                : localGame
                  ? t("请登录 TagAI 后使用主钱包交易。")
                  : t("浏览无需连接钱包。输入主钱包地址后可生成交易指令。")}
            </ListEmpty>
          )}
          {gallery ? (
            <ArtifactGallery />
          ) : selling && owner === zeroAddress ? null : (
            <ArtifactRows
              key={pathname + owner}
              owner={owner}
              inventory={selling}
              empty={empty}
              renderCard={(row, data, refresh) => (
                <Trade
                  key={String(row.id)}
                  row={row}
                  owner={owner}
                  data={data}
                  refresh={refresh}
                />
              )}
            />
          )}
        </section>
      </div>
    </Page>
  );
}
