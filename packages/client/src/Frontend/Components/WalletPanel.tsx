import { OrderSpinner } from "./OrderSpinner";
import { useState } from "react";
import styled from "styled-components";
import { formatEther, type Address } from "viem";
import { language, t } from "../i18n/locale";

const Surface = styled.div`
  && {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
    padding: 3px 0 10px;
    font-size: 13px;
    line-height: 1.45;
    color: #dfedff;
    --muted: #acbcd9;
    --mint: #83f6dd;
    --line: #93b2ee32;
  }
  && button,
  && input {
    color: inherit;
    justify-content: center;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 36px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: #809ce912;
    padding: 6px 9px;
    font: inherit;
    transition:
      background 0.15s,
      border-color 0.15s;
  }
  && button:hover:not(:disabled) {
    color: white;
    background: #809ce92b;
    border-color: #9eafff80;
  }
  && button:disabled {
    opacity: 0.48;
    cursor: default;
  }
  && input {
    background: #070e22;
    width: 100%;
    cursor: text;
    color: white;
  }
  input::placeholder {
    color: #93a5c6;
  }
  svg {
    flex: none;
  }
  .identity {
    background: radial-gradient(ellipse at 0 0, #0db9a034, transparent 63%),
      linear-gradient(125deg, #111e39, #0a1128);
    border: 1px solid #83bedb42;
    padding: 12px 13px;
    border-radius: 12px;
  }
  .mode,
  .address,
  .metrics,
  .actions,
  summary {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .mode {
    padding-bottom: 10px;
    border-bottom: 1px solid var(--line);
    margin-bottom: 4px;
    flex-wrap: wrap;
  }
  .mode strong {
    font-size: 15px;
    font-weight: 600;
    color: white;
  }
  .emblem {
    color: var(--mint);
    width: 30px;
    height: 30px;
    display: grid;
    place-items: center;
    border: 1px solid #66ffda47;
    background: #47e6d11c;
    border-radius: 9px;
  }
  .tag {
    margin-left: auto;
    font-size: 11px;
    padding: 3px 8px;
    border-radius: 20px;
    color: var(--muted);
    background: #a8c0ff14;
  }
  .valid {
    color: var(--mint);
    background: #40e5be19;
  }
  .warn {
    color: #ffcf84;
  }
  .address,
  .metrics,
  .hint {
    color: var(--muted);
    font-size: 12px;
  }
  .address {
    justify-content: space-between;
  }
  && .address button {
    border: 0;
    background: none;
    padding: 3px 0 3px 5px;
    color: #dceaff;
    min-height: 32px;
    font:
      13px ui-monospace,
      monospace;
  }
  && .address button:hover {
    background: none;
    color: var(--mint);
  }
  .address svg {
    color: #91afd1;
  }
  .metrics {
    border-top: 1px solid var(--line);
    margin-top: 4px;
    padding-top: 10px;
  }
  .metrics > div {
    flex: 1;
    min-width: 0;
  }
  .metrics > div + div {
    border-left: 1px solid var(--line);
    padding-left: 12px;
  }
  .metrics b {
    display: block;
    font-size: 14px;
    font-weight: 550;
    color: #f2f7ff;
    margin-top: 3px;
    overflow-wrap: anywhere;
  }
  .metrics b.warn {
    color: #ffcf84;
  }
  .metrics span {
    font-size: 11px;
    color: var(--muted);
  }
  .actions > button {
    flex: 1;
    font-size: 12px;
  }
  && .primary {
    font-weight: 650;
    color: #062529;
    background: var(--mint);
    border-color: transparent;
    min-height: 39px;
  }
  && .primary:hover:not(:disabled) {
    background: #acffeb;
    color: #062529;
  }
  && .switch {
    color: var(--mint);
    background: #53ffdd0d;
    border-color: #64fcdc50;
  }
  .hint {
    line-height: 1.55;
    margin: 0;
  }
  summary {
    cursor: pointer;
    color: var(--muted);
    font-size: 12px;
    min-height: 32px;
    justify-content: space-between;
    list-style: none;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  summary::after {
    content: "+";
    font-size: 17px;
  }
  details[open] summary::after {
    content: "−";
  }
  .more {
    display: grid;
    gap: 8px;
  }
  && .danger {
    color: #ffadb9;
    border-color: #ff9aaa45;
    background: #f45a8210;
  }
  && .danger:hover:not(:disabled) {
    background: #bd42544a;
    border-color: #fa8b9a;
  }
  .feedback {
    position: sticky;
    bottom: 0;
    background: #0e1b33;
    border: 1px solid var(--line);
    border-radius: 7px;
    padding: 8px;
    text-align: center;
    overflow-wrap: anywhere;
  }
  @media (max-width: 360px) {
    .identity {
      padding: 10px;
    }
    .metrics b {
      font-size: 12px;
    }
    .actions {
      flex-wrap: wrap;
    }
    .mode strong {
      font-size: 13px;
    }
  }
`;

const paths = {
  browser: "M3 4h18v13H3z M3 8h18 M9 21h6 M12 17v4",
  agent: "M4 7h16v13H4z M12 3v4 M9 12v2 M15 12v2 M1 12v3 M23 12v3",
  copy: "M9 9h11v12H9z M15 6V3H4v12h2",
  gas: "M14 2 4 14h7l-1 8 10-13h-7z",
  renew: "M3 4v6h6 M3.5 10a9 9 0 1 1 1 7 M12 8v5l3 2",
  switch: "M3 7h17l-4-4 M21 17H4l4 4",
};
function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

type Props = {
  player: Address;
  delegate?: Address;
  info?: { authorized: boolean; balance: bigint; expires: number };
  enabled: boolean;
  failed: boolean;
  loading: boolean;
  busy: boolean;
  revoking: boolean;
  feedback: string;
  password: string;
  onPassword: (value: string) => void;
  onUnlock: () => void;
  onAgent: () => void;
  onRevoke: () => void;
  onRequest: (action: string) => void;
  onCopy: (address: Address) => void;
  onRetry: () => void;
};

export function WalletPanel({
  player,
  delegate,
  info,
  enabled,
  failed,
  loading,
  busy,
  revoking,
  feedback,
  password,
  onPassword,
  onUnlock,
  onAgent,
  onRevoke,
  onRequest,
  onCopy,
  onRetry,
}: Props) {
  const [confirm, setConfirm] = useState(false);
  const valid = info?.authorized;
  const balance = info && formatEther(info.balance);
  const low = info && info.balance < 50000000000000n;
  const expiry = valid && new Date(info.expires * 1000);
  const address = (name: string, value: Address) => (
    <div className="address">
      {name}
      <button
        title={value}
        aria-label={t("复制{0}", name)}
        onClick={() => onCopy(value)}
      >
        {value.slice(0, 6)}…{value.slice(-6)}
        <Icon name="copy" />
      </button>
    </div>
  );
  const pair = (
    <button
      className={valid ? "" : "primary"}
      onClick={() => onRequest(t("请为我开启浏览器操作并发送配对链接"))}
    >
      <Icon name="copy" />
      {t("复制授权指令")}
    </button>
  );
  return (
    <Surface
      onKeyDown={(e) => {
        if (e.key !== "Escape") e.stopPropagation();
      }}
    >
      <div className="identity">
        <div className="mode">
          <span className="emblem">
            <Icon name={enabled ? "browser" : "agent"} />
          </span>
          <strong>{enabled ? t("浏览器操作") : t("Agent 操作模式")}</strong>
          <span className={"tag " + (valid ? "valid" : delegate ? "warn" : "")}>
            {loading
              ? t("读取中…")
              : valid
                ? t("已授权")
                : info
                  ? t("已失效")
                  : failed
                    ? t("暂时无法读取")
                    : t("未配对")}
          </span>
        </div>
        {address(t("主钱包"), player)}
        {delegate && address(t("代理地址"), delegate)}
        {info && (
          <div className="metrics">
            <div title={balance + " BNB"}>
              {low ? t("Gas 不足") : t("Gas 余额")}
              <b className={low ? "warn" : ""}>
                {info.balance > 0n && info.balance < 1000000000000n
                  ? "<0.000001"
                  : balance?.replace(/(\.\d{6})\d+$/, "$1")}{" "}
                <span>BNB</span>
              </b>
            </div>
            <div>
              {t("授权到期")}
              <b title={expiry ? expiry.toLocaleString(language) : undefined}>
                {expiry
                  ? expiry.toLocaleString(language, {
                      month: "2-digit",
                      day: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                      hour12: false,
                    })
                  : "—"}
              </b>
            </div>
          </div>
        )}
      </div>
      {valid ? (
        <>
          {enabled ? (
            <button className="switch" disabled={busy} onClick={onAgent}>
              <Icon name="switch" />
              {t("切换为 Agent 操作")}
            </button>
          ) : (
            <>
              <input
                type="password"
                autoComplete="off"
                placeholder={t("输入本地密码")}
                aria-label={t("输入本地密码")}
                value={password}
                disabled={busy}
                onChange={(e) => onPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    password &&
                    !busy &&
                    !e.nativeEvent.isComposing
                  )
                    onUnlock();
                }}
              />
              <button
                className="primary"
                disabled={busy || !password}
                onClick={onUnlock}
              >
                {t("启用浏览器操作")}
              </button>
            </>
          )}
          <p className="hint">
            {t(
              "授权期内，此浏览器会自动解锁。共用设备请在离开前切换为 Agent 操作。",
            )}
          </p>
          <div className="actions">
            <button onClick={() => onRequest(t("请为我的浏览器代理补充 Gas"))}>
              <Icon name="gas" />
              {t("请求补充 Gas")}
            </button>
            <button onClick={() => onRequest(t("请为我的浏览器代理续期"))}>
              <Icon name="renew" />
              {t("请求续期")}
            </button>
          </div>
          <details
            onToggle={(e) => {
              if (!e.currentTarget.open) setConfirm(false);
            }}
          >
            <summary>{t("配对与撤销")}</summary>
            <div className="more">
              {pair}
              <button onClick={() => onRequest(t("请撤销我的浏览器授权"))}>
                {t("通过 Agent 撤销")}
              </button>
              {enabled &&
                (confirm ? (
                  <>
                    <p className="hint">
                      {t(
                        "撤销将提交链上交易。再次使用浏览器操作需要重新授权。",
                      )}
                    </p>
                    <div className="actions">
                      <button disabled={busy} onClick={() => setConfirm(false)}>
                        {t("取消")}
                      </button>
                      <button
                        disabled={busy}
                        aria-busy={revoking}
                        className="danger"
                        onClick={() => {
                          onRevoke();
                        }}
                      >
                        {revoking ? <OrderSpinner /> : t("确认撤销")}
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    disabled={busy}
                    className="danger"
                    onClick={() => setConfirm(true)}
                  >
                    {t("撤销授权")}
                  </button>
                ))}
            </div>
          </details>
        </>
      ) : (
        !loading &&
        (failed ? (
          <button onClick={onRetry}>{t("请重试")}</button>
        ) : (
          <>
            <p className="hint">
              {t("将授权指令发给 Agent，打开返回的链接即可配对此浏览器。")}
            </p>
            {pair}
          </>
        ))
      )}
      {(feedback || busy) && (
        <div className="feedback" role="status">
          {busy ? t("处理中…") : feedback}
        </div>
      )}
    </Surface>
  );
}
