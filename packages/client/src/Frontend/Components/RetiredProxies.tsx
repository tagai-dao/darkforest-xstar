import { drainProxyGas } from "@backend/BrowserWallet/proxyGas";
import { chain, listKeys } from "@backend/BrowserWallet/session";
import { useEffect, useState } from "react";
import { formatEther, type Address } from "viem";
import { t } from "../i18n/locale";
import { useBrowserPending } from "../Utils/useBrowserMode";

type Retired = { delegate: Address; balance: bigint };

/** 换下来的旧代理里还有余额时，用旧密码把 Gas 转回主钱包。 */
export function RetiredProxies({
  player,
  current,
}: {
  player: Address;
  current?: Address;
}) {
  const pending = useBrowserPending();
  const [retired, setRetired] = useState<Retired[]>([]);
  const [selected, setSelected] = useState<Address>();
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let live = true;
    void listKeys(player)
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.delegate !== current)
            .map(async ({ delegate }) => ({
              delegate,
              balance: await chain.getBalance({ address: delegate }),
            })),
        ),
      )
      .then((list) => {
        if (live) setRetired(list.filter((item) => item.balance > 0n));
      })
      // 只是附加信息，读不到就先不显示。
      .catch(() => {
        if (live) setRetired([]);
      });
    return () => {
      live = false;
    };
  }, [player, current, revision]);

  async function drain(delegate: Address) {
    setBusy(true);
    setMessage(t("处理中…"));
    try {
      await drainProxyGas(player, delegate, password);
      setSelected(undefined);
      setMessage(t("已转回主钱包"));
    } catch (error) {
      setMessage(
        error instanceof DOMException && error.name === "OperationError"
          ? t("本地密码错误")
          : error instanceof Error
            ? error.message
            : String(error),
      );
    } finally {
      setPassword("");
      setBusy(false);
      setRevision((value) => value + 1);
    }
  }

  // 没有旧余额时整块不显示；刚转完要留着结果提示。
  if (!current || (!retired.length && !message)) return null;
  return (
    <section aria-label={t("其他代理地址的余额")}>
      <strong>{t("其他代理地址的余额")}</strong>
      <small>
        {t("之前未结束的局可能还在用这些地址付 Gas，确认不再需要后再转回。")}
      </small>
      {retired.map(({ delegate, balance }) => (
        <div key={delegate} style={{ display: "grid", gap: 6 }}>
          <code>{delegate}</code>
          <small>
            {formatEther(balance)} {chain.chain.nativeCurrency.symbol}
          </small>
          {selected === delegate ? (
            <form
              style={{ display: "grid", gap: 6 }}
              onSubmit={(event) => {
                event.preventDefault();
                if (password && !busy && !pending) void drain(delegate);
              }}
            >
              <input
                type="password"
                autoComplete="off"
                aria-label={t("该地址的本地密码")}
                placeholder={t("该地址的本地密码")}
                value={password}
                disabled={busy}
                onChange={(event) => setPassword(event.target.value)}
              />
              <button type="submit" disabled={busy || !!pending || !password}>
                {t("全部转回主钱包")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setSelected(undefined);
                  setPassword("");
                }}
              >
                {t("取消")}
              </button>
            </form>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setSelected(delegate);
                setPassword("");
                setMessage("");
              }}
            >
              {t("转回主钱包")}
            </button>
          )}
        </div>
      ))}
      {message && <small role="status">{message}</small>}
    </section>
  );
}
