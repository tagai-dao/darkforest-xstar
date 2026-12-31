import { mainWalletAction } from "@backend/BrowserWallet/mainWalletActions";
import { chain } from "@backend/BrowserWallet/session";
import { identity, login } from "@backend/BrowserWallet/tagai";
import { OrderSpinner } from "@frontend/Components/OrderSpinner";
import { resolveNftImage } from "@frontend/Components/stakedNftImage";
import { WalletActionDialog } from "@frontend/Components/WalletActionDialog";
import { t } from "@frontend/i18n/locale";
import { usePendingOrder } from "@frontend/Utils/useBrowserMode";
import { useEffect, useState } from "react";
import { type Address, formatEther, formatUnits, type Hex } from "viem";

import styles from "./HomePurchaseDialog.module.css";
import { UNI_ROUTER } from "./homePurchases";
import {
  checkedNftOrder,
  checkedTokenOrder,
  type Inventory,
  inventoryPageSize,
  type NftMarket,
  parseShopAmount,
  quoteToken,
  readInventory,
  type ShopAccount,
  type TokenQuote,
} from "./homeShop";

export type Purchase = { token: Address; symbol: string; nft?: Address };
type Order = { to: Address; data: Hex; value: bigint };

function amount(value: bigint, decimals: number, places = decimals) {
  const [whole, fraction] = formatUnits(value, decimals).split(".");
  if (whole === "0" && value > 0n) return formatUnits(value, decimals);
  const part = fraction?.slice(0, places).replace(/0+$/, "");
  return BigInt(whole).toLocaleString("en-US") + (part ? "." + part : "");
}

function Fee({ value }: { value: bigint }) {
  const exact = formatEther(value);
  const compact = Number(exact).toLocaleString("en-US", {
    maximumSignificantDigits: 5,
    useGrouping: false,
  });
  return (
    <span title={exact + " BNB"}>
      {t("手续费")} {compact === exact ? "" : "≈ "}
      {compact} BNB
    </span>
  );
}

function failure(error: unknown) {
  if (
    error &&
    typeof error === "object" &&
    "code" in error &&
    error.code === 4001
  )
    return t("已取消交易");
  if (
    error instanceof Error &&
    error.name === "Error" &&
    error.message.length <= 160 &&
    !/https?:/.test(error.message)
  )
    return error.message;
  return t("交易未完成，请核对钱包和链上记录");
}

const pendingKind = {
  "buy-game-token": "token",
  "buy-pool-nft": "nft",
  "approve-pool-nft": undefined,
} as const;

function usePurchase(market: ShopAccount) {
  const [status, setStatus] = useState("");
  const [hash, setHash] = useState<Hex>();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const pending = usePendingOrder();

  function clear() {
    setMessage("");
    setError("");
    setHash(undefined);
  }

  async function submit(
    action: keyof typeof pendingKind,
    check: () => Promise<Order>,
    refresh: () => void,
  ) {
    clear();
    if (!market.player) {
      try {
        await login();
      } catch {
        setError(t("无法启动 TagAI 登录"));
      }
      return;
    }
    setStatus(t("正在核对报价…"));
    try {
      const receipt = await mainWalletAction(
        action,
        market.world,
        market.player,
        async (signer) => {
          const { to, data, value } = await check();
          setStatus(t("请在主钱包确认"));
          return signer.send(to, data, value, {
            pendingPurchase: pendingKind[action],
            onBroadcast(tx) {
              setHash(tx);
              setStatus(t("等待链上确认…"));
            },
          });
        },
      );
      setHash(receipt);
      setMessage(
        action === "approve-pool-nft"
          ? t("授权成功，请核对费用后确认购买")
          : t("购买成功"),
      );
      refresh();
    } catch (e) {
      setError(failure(e));
      refresh();
    } finally {
      setStatus("");
    }
  }
  const feedback = (
    <>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      {(message || hash) && (
        <p role="status" className={styles.feedback}>
          {message}
          {hash && (
            <a
              target="_blank"
              rel="noreferrer"
              href={`https://bscscan.com/tx/${hash}`}
            >
              {t("查看交易")} ↗
            </a>
          )}
        </p>
      )}
    </>
  );
  return { submit, clear, feedback, disabled: !!pending, status };
}
type Checkout = ReturnType<typeof usePurchase>;

function Submit({
  checkout,
  player,
  label,
  blocked,
}: {
  checkout: Checkout;
  player?: Address;
  label: string;
  blocked?: boolean;
}) {
  return (
    <button
      className={styles.submit}
      type="submit"
      disabled={
        !!checkout.status || checkout.disabled || Boolean(player && blocked)
      }
      aria-busy={!!checkout.status}
    >
      {checkout.status && <OrderSpinner />}
      {checkout.status || (!player ? t("登录 TagAI") : label)}
    </button>
  );
}

function TokenForm({
  market,
  symbol,
  checkout,
}: {
  market: ShopAccount;
  symbol: string;
  checkout: Checkout;
}) {
  const [value, setValue] = useState("0.01");
  const [version, reload] = useState(0);
  const [result, setResult] = useState<TokenQuote>();
  const [error, setError] = useState("");
  const input = parseShopAmount(value);
  const quote = result?.route.amount === input ? result : undefined;
  const insufficient =
    quote?.balance !== undefined && quote.balance <= quote.route.amount;
  const refresh = () => {
    setResult(undefined);
    setError("");
    reload((n) => n + 1);
  };
  const { world, token, player } = market;
  useEffect(() => {
    if (!input) return;
    let current = true;
    const timer = setTimeout(() => {
      void quoteToken(chain, { world, token, player }, input)
        .then((q) => {
          if (current) setResult(q);
        })
        .catch((e) => {
          if (!current) return;
          if (e.message === "NO_EXTERNAL_POOL")
            setError(t("当前测试社区没有外部购买池。"));
          else if (e.message === "Token market unavailable")
            setError(t("代币市场暂不可交易，请稍后刷新"));
          else setError(t("暂时无法获取报价，请刷新重试"));
        });
    }, 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [world, token, player, input, version]);

  const waiting = input && !error ? <OrderSpinner /> : "—";
  const venue =
    quote?.route.router === UNI_ROUTER
      ? "Uniswap v4 · 0.25%"
      : t("PancakeSwap Infinity · 官方池");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!player || (quote && !insufficient)) {
          void checkout.submit(
            "buy-game-token",
            () => {
              if (!quote) throw Error(t("暂时无法获取报价，请刷新重试"));
              return checkedTokenOrder(chain, market, quote);
            },
            refresh,
          );
        }
      }}
    >
      <label className={styles.inputBox}>
        <span>{t("支付金额")}</span>
        <span className={styles.amount}>
          <input
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.0"
            value={value}
            maxLength={40}
            disabled={!!checkout.status}
            onChange={(e) => {
              checkout.clear();
              setValue(e.target.value.trim());
              refresh();
            }}
          />
          <b>BNB</b>
        </span>
        {quote?.balance !== undefined && (
          <span>
            {t("可用")} {formatEther(quote.balance)} BNB
          </span>
        )}
      </label>
      <div className={styles.receive}>
        <span>{t("预计收到")}</span>
        <strong
          title={quote ? formatUnits(quote.out, quote.decimals) : undefined}
        >
          {quote ? amount(quote.out, quote.decimals, 6) : waiting} {symbol}
        </strong>
        {quote?.tokenBalance !== undefined && (
          <span>
            {t("持有")} {amount(quote.tokenBalance, quote.decimals, 6)} {symbol}
          </span>
        )}
      </div>
      <dl className={styles.summary}>
        <dt>{t("交易池")}</dt>
        <dd>{quote ? venue : "—"}</dd>
        <dt>{t("滑点上限")}</dt>
        <dd>0.5%</dd>
        <dt>{t("最低收到")}</dt>
        <dd
          title={quote ? formatUnits(quote.minimum, quote.decimals) : undefined}
        >
          {quote
            ? amount(quote.minimum, quote.decimals, 6) + " " + symbol
            : "—"}
        </dd>
      </dl>
      {(!input || error || insufficient) && (
        <p role="alert" className={styles.error}>
          {!input
            ? t("请输入有效的 BNB 金额")
            : error || t("主钱包 BNB 不足，请预留 Gas")}
        </p>
      )}
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.refresh}
          disabled={!input || !!checkout.status}
          onClick={() => {
            checkout.clear();
            refresh();
          }}
        >
          {t("刷新报价")}
        </button>
        <Submit
          checkout={checkout}
          player={player}
          label={t("确认购买")}
          blocked={!quote || insufficient}
        />
      </div>
      {checkout.feedback}
    </form>
  );
}

function NftArt({ uri, id }: { uri?: string; id: bigint }) {
  const [urls, setUrls] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!uri) return;
    const abort = new AbortController();
    void resolveNftImage(uri, abort.signal)
      .then((image) => {
        if (abort.signal.aborted) return;
        const prefix = "https://gateway.pinata.cloud/ipfs/";
        if (image.startsWith(prefix)) {
          const path = image.slice(prefix.length);
          setUrls([
            "https://ipfs.4everland.io/ipfs/" + path,
            image,
            "https://ipfs.io/ipfs/" + path,
          ]);
        } else setUrls([image]);
      })
      .catch(() => {});
    return () => abort.abort();
  }, [uri]);
  return (
    <div className={styles.art}>
      {!loaded && <span aria-hidden="true">#{id.toString()}</span>}
      {urls.length > 0 && (
        <img
          src={urls[0]}
          alt=""
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => setUrls((previous) => previous.slice(1))}
        />
      )}
    </div>
  );
}

function NftForm({
  market,
  symbol,
  checkout,
}: {
  market: NftMarket;
  symbol: string;
  checkout: Checkout;
}) {
  const [page, setPage] = useState(0);
  const [version, reload] = useState(0);
  const [stock, setStock] = useState<Inventory>();
  const [specific, setSpecific] = useState(false);
  const [selected, setSelected] = useState<bigint>();
  const [error, setError] = useState("");
  const { world, nft, token, player } = market;
  const refresh = (next = page) => {
    setError("");
    setStock(undefined);
    setPage(next);
    reload((n) => n + 1);
  };
  useEffect(() => {
    let current = true;
    void readInventory(chain, { world, nft, token, player }, page)
      .then((value) => {
        if (!current) return;
        setSelected((previous) =>
          value.items.some((item) => item.id === previous)
            ? previous
            : undefined,
        );
        setStock(value);
      })
      .catch((e) => {
        if (!current) return;
        setError(
          e.name === "Error" ? e.message : t("无法读取 AMM 库存和费用，请重试"),
        );
      });
    return () => {
      current = false;
    };
  }, [world, nft, token, player, page, version]);
  const selectedFee = specific ? stock?.fees?.specific : stock?.fees?.normal;
  const needsSelection = specific && selected === undefined;
  const approve = stock && stock.allowance < stock.cost;
  const shortage =
    stock?.tokenBalance !== undefined && stock.tokenBalance < stock.cost;
  const gas =
    stock?.balance !== undefined &&
    selectedFee !== undefined &&
    stock.balance <= selectedFee;
  const go = (next: number) => {
    checkout.clear();
    setSelected(undefined);
    refresh(next);
  };
  function choose(id?: bigint) {
    checkout.clear();
    setSelected(id);
    setSpecific(id !== undefined);
  }
  const pages = stock ? Math.ceil(Number(stock.count) / inventoryPageSize) : 0;
  let hint = t("队首以成交时为准。点选任意 NFT 可锁定编号。");
  if (needsSelection) hint = t("请选择一枚在售 NFT。");
  else if (specific) hint = t("仅购买指定编号，已售出时交易会回滚。");

  let button =
    selected === undefined ? t("确认队首购买") : t("确认购买 #{0}", selected);
  if (needsSelection) button = t("选择 NFT");
  else if (approve) button = t("授权 {0}", symbol);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (
          stock &&
          stock.fees &&
          (!player || (!shortage && !gas && !needsSelection))
        ) {
          void checkout.submit(
            approve ? "approve-pool-nft" : "buy-pool-nft",
            () => checkedNftOrder(chain, market, stock, selected, !!approve),
            () => {
              refresh(approve ? page : 0);
            },
          );
        }
      }}
    >
      <div className={styles.line}>
        <strong>
          {t("AMM 在售")} {stock?.count.toString() ?? "—"}
        </strong>
        <button
          className={styles.link}
          type="button"
          disabled={!!checkout.status || (!stock && !error)}
          onClick={() => go(0)}
        >
          {t("刷新")}
        </button>
      </div>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      {!error && !stock && (
        <p role="status">
          <OrderSpinner /> {t("正在读取 NFT 库存…")}
        </p>
      )}
      {stock && !stock.fees && (
        <p role="status">{t("本局 NFT 暂无可购买库存")}</p>
      )}
      {stock?.fees && selectedFee !== undefined && (
        <>
          <div className={styles.choices}>
            <button
              type="button"
              disabled={!!checkout.status}
              onClick={() => choose()}
              aria-pressed={!specific}
            >
              <b>
                {t("队首购买")} · #{String(stock.head)}
              </b>
              <Fee value={stock.fees.normal} />
            </button>
            <button
              type="button"
              disabled={!!checkout.status}
              onClick={() => {
                checkout.clear();
                setSpecific(true);
              }}
              aria-pressed={specific}
            >
              <b>
                {t("指定购买")}
                {selected !== undefined ? " · #" + selected.toString() : ""}
              </b>
              <Fee value={stock.fees.specific} />
            </button>
          </div>
          <div className={styles.stock} aria-label={t("选择 NFT")}>
            {stock.items.map(({ id, uri }) => (
              <button
                key={id.toString()}
                type="button"
                disabled={!!checkout.status}
                aria-pressed={id === (specific ? selected : stock.head)}
                aria-label={t("指定购买 NFT #{0}", id)}
                onClick={() => choose(id)}
              >
                <NftArt id={id} uri={uri} />
                <span>
                  #{String(id)}
                  {id === stock.head && <small>{t("队首")}</small>}
                </span>
              </button>
            ))}
          </div>
          {pages > 1 && (
            <div className={styles.pages}>
              <button
                type="button"
                className={styles.link}
                disabled={page === 0 || !!checkout.status}
                onClick={() => go(page - 1)}
              >
                {t("上一页")}
              </button>
              {page + 1} / {pages}
              <button
                type="button"
                className={styles.link}
                disabled={page + 1 >= pages || !!checkout.status}
                onClick={() => go(page + 1)}
              >
                {t("下一页")}
              </button>
            </div>
          )}
          <p className={styles.hint}>{hint}</p>
          <dl className={styles.summary}>
            <dt>{t("每枚价格")}</dt>
            <dd>
              {amount(stock.cost, stock.decimals)} {symbol}
            </dd>
            <dt>{t("交易手续费")}</dt>
            <dd>{formatEther(selectedFee - stock.fees.platform)} BNB</dd>
            <dt>{t("平台手续费")}</dt>
            <dd>{formatEther(stock.fees.platform)} BNB</dd>
            <dt>{t("合计支付")}</dt>
            <dd>
              <strong>
                {amount(stock.cost, stock.decimals)} {symbol} +{" "}
                {formatEther(selectedFee)} BNB
              </strong>
            </dd>
          </dl>
          {stock.tokenBalance !== undefined && stock.balance !== undefined && (
            <p className={styles.hint}>
              {t("可用")} {amount(stock.tokenBalance, stock.decimals, 5)}{" "}
              {symbol} · {formatEther(stock.balance)} BNB
            </p>
          )}
          {shortage || gas ? (
            <p role="alert" className={styles.error}>
              {shortage
                ? t("购买 NFT 的游戏代币余额不足")
                : t("主钱包 BNB 不足，请预留 Gas")}
            </p>
          ) : (
            player &&
            approve && (
              <p className={styles.hint}>
                {t(
                  "先授权本次所需的 {0} {1}，再确认购买。",
                  amount(stock.cost, stock.decimals),
                  symbol,
                )}
              </p>
            )
          )}
          <Submit
            checkout={checkout}
            player={player}
            blocked={shortage || gas || needsSelection}
            label={button}
          />
        </>
      )}
      {checkout.feedback}
    </form>
  );
}

export function HomePurchaseDialog({
  purchase,
  world,
  onClose,
}: {
  purchase: Purchase;
  world: Address;
  onClose: () => void;
}) {
  const { token, symbol, nft } = purchase;
  const player = identity()?.address;
  const market = { token, world, player };
  const checkout = usePurchase(market);
  return (
    <WalletActionDialog
      className={styles.dialog}
      title={nft ? t("购买矿池资格 NFT") : t("购买 {0}", symbol)}
      wide={!!nft}
      onClose={onClose}
      busy={!!checkout.status}
    >
      <div className={styles.wallet}>
        {player ? (
          <span title={player}>
            {t("主钱包")} {player.slice(0, 6)}…{player.slice(-4)}
          </span>
        ) : (
          <span>{t("登录后使用主钱包购买")}</span>
        )}
        <span>{t("Gas 另计")}</span>
      </div>
      {nft ? (
        <NftForm
          market={{ ...market, nft }}
          checkout={checkout}
          symbol={symbol}
        />
      ) : (
        <TokenForm market={market} checkout={checkout} symbol={symbol} />
      )}
    </WalletActionDialog>
  );
}
