import { drainProxyGas, proxyBalances } from "@backend/BrowserWallet/proxyGas";
import { chain, listKeys } from "@backend/BrowserWallet/session";
import { useEffect, useState } from "react";
import { type Address, formatEther } from "viem";

import { t } from "../i18n/locale";
import { useBrowserPending } from "../Utils/useBrowserMode";

type Retired = { delegate: Address; balance: bigint };

/** 换下来的旧代理里还有余额时，用旧密码把 Gas 转回主钱包。 */
export function RetiredProxies({
  player,
  current,
  includeCurrent = false,
}: {
  player: Address;
  current?: Address;
  includeCurrent?: boolean;
}) {
  const pending = useBrowserPending();
  const [retired, setRetired] = useState<Retired[]>([]);
  const [selected, setSelected] = useState<Address>();
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let live = true;
    if (!includeCurrent && !current) return;
    setFailed(false);
    void listKeys(player)
      .then((keys) =>
        proxyBalances(
          keys
            .filter((key) => includeCurrent || key.delegate !== current)
            .map(({ delegate }) => delegate),
        ),
      )
      .then((list) => {
        if (live) setRetired(list.filter((item) => item.balance > 0n));
      })
      .catch(() => {
        if (live) {
          setRetired([]);
          setFailed(true);
        }
      });
    return () => {
      live = false;
    };
  }, [player, current, revision, includeCurrent]);

  async function drain(delegate: Address) {
    setBusy(true);
    setMessage(t("处理中…"));
    try {
      await drainProxyGas(player, delegate, password);
      setSelected(undefined);
      setMessage(t("已转回主钱包"));
    } catch (error) {
      if (error instanceof DOMException && error.name === "OperationError")
        setMessage(t("本地密码错误"));
      else setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setPassword("");
      setBusy(false);
      setRevision((value) => value + 1);
    }
  }

  // 没有旧余额时整块不显示；刚转完要留着结果提示。
  if ((!current && !includeCurrent) || (!retired.length && !message && !failed))
    return null;
  const label = includeCurrent
    ? t("取回代理钱包 Gas")
    : t("其他代理地址的余额");
  return (
    <section aria-label={label}>
      <strong>{label}</strong>
      {failed && (
        <button type="button" onClick={() => setRevision((value) => value + 1)}>
          {t("读取失败，点击重试")}
        </button>
      )}
      <small>
        {t(
          "代理余额由本机私钥转回主钱包，请确认其他游戏操作不再需要这些 Gas。",
        )}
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
