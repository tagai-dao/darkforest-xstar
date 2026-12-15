import { copyText } from "@backend/GameLogic/moveOrder";
import { formatWholeToken } from "@df/gamelogic";
import { t } from "@frontend/i18n/locale";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import styled from "styled-components";
import type { Address, PublicClient } from "viem";

import {
  parsePurchaseAmount,
  quoteHomeTokenBuy,
  tokenPurchaseInstructions,
} from "../Pages/homePurchases";
import { WalletActionDialog } from "./WalletActionDialog";

const Field = styled.label`
  display: block;
  color: var(--lobby-muted, #b5c7de);
`;

const Amount = styled.span`
  display: flex;
  align-items: center;
  margin-top: 6px;
  border: 1px solid #42617a;
  border-radius: 5px;
  background: #080f1c;

  input {
    min-width: 0;
    width: 100%;
    padding: 8px 11px;
    border: 0;
    color: #eef5ff;
    background: transparent;
    font: inherit;
  }

  span {
    flex: none;
    padding-inline: 10px;
    white-space: nowrap;
  }
`;

const Estimate = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin: 10px 0 5px;
  color: var(--lobby-muted, #b5c7de);

  strong {
    min-width: 0;
    color: var(--lobby-accent, #8ce7f5);
    text-align: right;
    overflow-wrap: anywhere;
  }
`;

const Hint = styled.p`
  margin: 0 0 12px;
  color: var(--lobby-muted, #b5c7de);
  font-size: 12px;
  overflow-wrap: anywhere;
`;

const Primary = styled.button`
  min-height: 36px;
  padding: 5px 11px;
  border: 1px solid #477879;
  border-radius: 4px;
  color: var(--lobby-accent, #8ce7f5);
  background: #162b35;
  font: inherit;
  font-weight: 700;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: #1d3c46;
  }

  &:disabled {
    opacity: 0.55;
    cursor: default;
  }
`;

export function TokenPurchase({
  token,
  symbol,
  publicClient,
  renderTrigger,
  copyLabel = t("复制购买指令"),
}: {
  token: Address;
  symbol: string;
  publicClient: PublicClient;
  renderTrigger: (open: () => void) => ReactNode;
  copyLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  return (
    <>
      {renderTrigger(() => setOpen(true))}
      {open && (
        <PurchaseContent
          token={token}
          symbol={symbol}
          publicClient={publicClient}
          input={input}
          onInput={setInput}
          onClose={() => setOpen(false)}
          copyLabel={copyLabel}
        />
      )}
    </>
  );
}

function PurchaseContent({
  token,
  symbol,
  publicClient,
  input,
  onInput,
  onClose,
  copyLabel,
}: {
  token: Address;
  symbol: string;
  publicClient: PublicClient;
  input: string;
  onInput: (value: string) => void;
  onClose: () => void;
  copyLabel: string;
}) {
  const amountInput = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const [quote, setQuote] = useState<{ amount: bigint; estimate?: string }>();
  const [copy, setCopy] = useState<{ amount: bigint; ok: boolean }>();
  const amount = parsePurchaseAmount(input);

  useEffect(() => {
    if (amount === undefined) return;
    let stopped = false;
    const timer = window.setTimeout(() => {
      void quoteHomeTokenBuy(publicClient, token, amount)
        .then(({ out, decimals }) => {
          if (!stopped) {
            setQuote({ amount, estimate: formatWholeToken(out, decimals) });
          }
        })
        .catch(() => {
          if (!stopped) setQuote({ amount });
        });
    }, 350);
    return () => {
      window.clearTimeout(timer);
      stopped = true;
    };
  }, [amount, publicClient, token]);

  useEffect(() => {
    if (!copy?.ok) return;
    const timer = window.setTimeout(() => setCopy(undefined), 3000);
    return () => window.clearTimeout(timer);
  }, [copy]);

  const currentQuote = quote?.amount === amount ? quote : undefined;
  const currentCopy = copy?.amount === amount ? copy : undefined;
  let quoteText = "—";
  if (amount !== undefined) {
    quoteText = currentQuote ? t("暂时无法报价") : t("正在报价…");
    if (currentQuote?.estimate !== undefined) {
      quoteText = t("约 {0} {1}", currentQuote.estimate, symbol);
    }
  }

  return (
    <WalletActionDialog
      title={t("购买 {0}", symbol)}
      initialFocus={amountInput}
      onClose={onClose}
    >
      <Field>
        {t("支付金额")}
        <Amount>
          <input
            inputMode="decimal"
            placeholder="0.00"
            ref={amountInput}
            value={input}
            onChange={(event) => {
              const nextInput = event.target.value;
              if (parsePurchaseAmount(nextInput) !== amount) {
                setQuote(undefined);
                setCopy(undefined);
              }
              onInput(nextInput);
            }}
            aria-label={t("支付金额（BNB）")}
            aria-describedby={hintId}
          />
          <span>BNB</span>
        </Amount>
      </Field>
      <Estimate aria-live="polite">
        <span>{t("预计到账")}</span>
        <strong>{quoteText}</strong>
      </Estimate>
      <Hint id={hintId}>
        {input && amount === undefined
          ? t("请输入大于 0 的 BNB 金额，最多 18 位小数。")
          : t("以 Agent 获取的最新报价为准，确认后再提交交易。")}
      </Hint>
      <Primary
        type="button"
        disabled={amount === undefined}
        onClick={() => {
          if (amount === undefined) return;
          void copyText(tokenPurchaseInstructions(token, amount)).then((ok) =>
            setCopy({ amount, ok }),
          );
        }}
      >
        {currentCopy?.ok ? t("已复制指令") : copyLabel}
      </Primary>
      {currentCopy && (
        <Hint role="status">
          {currentCopy.ok
            ? t("粘贴到 Agent 对话中发送。")
            : t("复制失败，请检查浏览器的剪贴板权限后重试。")}
        </Hint>
      )}
    </WalletActionDialog>
  );
}
