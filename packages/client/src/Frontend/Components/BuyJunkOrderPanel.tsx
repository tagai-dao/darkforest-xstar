import { OrderButton } from "./OrderSpinner";
import { usePendingOrder } from "../Utils/useBrowserMode";
import {
  buyJunkWithMainWallet,
  handleMainWalletError,
  junkPurchaseAction,
} from "@backend/BrowserWallet/mainWalletActions";
import { localGame } from "@backend/BrowserWallet/tagai";
import { t } from "@frontend/i18n/locale";
import { useId, useState } from "react";
import styled from "styled-components";
import { formatEther } from "viem";

import { formatBuyJunkOrder } from "../../Backend/GameLogic/moveOrder";
import { useUIManager } from "../Utils/AppHooks";
import {
  GameListPanel,
  ListButton,
  ListEmpty,
  ListTable,
} from "./GameListPanel";
import {
  customJunkQuote,
  JUNK_LIMIT_STEP,
  type JunkTierQuote,
  junkTierQuotes,
} from "./junkTiers";

const Hint = styled.p`
  margin: 0;
  padding: 10px 14px;
  border-bottom: 1px solid #28394e;
  color: #a9bdd5;
`;

const QuoteTable = styled(ListTable)`
  th,
  td {
    text-align: right;
  }

  th:last-child,
  td:last-child {
    text-align: center;
  }
`;

const Owned = styled.span`
  color: #a9bdd5;
`;

const CustomQuote = styled.div`
  display: grid;
  gap: 8px;
  padding: 12px 14px;
  border-top: 1px solid #28394e;
  background: #111e30;

  label {
    font-weight: 650;
  }
`;

const CustomActions = styled.div`
  display: flex;
  gap: 8px;
`;

const LimitInput = styled.input`
  flex: 1;
  min-width: 0;
  padding: 5px 8px;
  border: 1px solid #324c68;
  border-radius: 5px;
  background: #0b1726;
  color: inherit;
  font: inherit;

  &::placeholder {
    color: #9cb2c9;
  }

  &[aria-invalid="true"] {
    border-color: #cf818a;
  }

  &:focus-visible {
    outline: 2px solid #8bdfff;
    outline-offset: 1px;
  }
`;

const QuoteFeedback = styled.div<{ $invalid: boolean }>`
  color: ${({ $invalid }) => ($invalid ? "#ffc1c8" : "#a9bdd5")};
  overflow-wrap: anywhere;

  strong {
    color: #f4d78b;
  }
`;

/**
 * 购买垃圾额度的价格弹窗。
 * 价格用链上读到的配置计算，和合约扣的钱一致。
 */
export function BuyJunkOrderPanel({
  junkLimit,
  onCopy,
  onClose,
}: {
  /** 这只钱包现在的额度上限。链上存的是档位乘以 1000。 */
  junkLimit: number | undefined;
  onCopy: (text: string, label: string) => void;
  onClose: () => void;
}) {
  const uiManager = useUIManager();
  const game = uiManager.getGameManager();
  const pending = usePendingOrder();
  const [customLimit, setCustomLimit] = useState("");
  const inputId = useId();
  const feedbackId = `${inputId}-quote`;

  const currentAllocation =
    junkLimit === undefined
      ? undefined
      : Math.floor(junkLimit / JUNK_LIMIT_STEP);
  const maxAllocation =
    game.getContractConstants().SPACE_JUNK_QUADRATIC_MAX_PURCHASE;
  const feeOf = (allocation: number) => game.getBuyJunkFee(allocation);
  const quotes =
    currentAllocation === undefined
      ? []
      : junkTierQuotes(currentAllocation, feeOf);
  const { quote: customQuote, error: customError } =
    currentAllocation === undefined
      ? {}
      : customJunkQuote(customLimit, currentAllocation, maxAllocation, feeOf);
  const handleCopyQuote = (quote: JunkTierQuote, custom = false) => {
    if (currentAllocation === undefined) return;
    if (localGame) {
      void buyJunkWithMainWallet(
        game.getContractAddress(),
        uiManager.getAccount(),
        currentAllocation,
        quote.allocation,
        quote.priceWei,
        custom,
      ).catch(handleMainWalletError);
      return;
    }
    onCopy(
      formatBuyJunkOrder({
        currentAllocation,
        allocation: quote.allocation,
        valueWei: quote.priceWei,
      }),
      t(
        "已复制购买 {0} 额度的命令，直接粘贴给 agent",
        quote.limit.toLocaleString("zh-CN"),
      ),
    );
  };

  return (
    <GameListPanel
      title={t("购买垃圾额度")}
      count={
        junkLimit !== undefined
          ? t("当前 {0}", junkLimit.toLocaleString("zh-CN"))
          : undefined
      }
      width={450}
      onClose={onClose}
      guidePanel="buy-junk"
      toolbar={
        currentAllocation !== undefined && (
          <Hint>
            {localGame
              ? t("价格为升到该档所需的 BNB。购买时请在主钱包确认。")
              : t(
                  "价格为升到该档所需的 BNB。点击购买后，将复制的命令粘贴给 agent。",
                )}
          </Hint>
        )
      }
    >
      {currentAllocation === undefined ? (
        <ListEmpty>{t("额度还没同步，请稍后再试。")}</ListEmpty>
      ) : (
        <>
          <QuoteTable>
            <table>
              <thead>
                <tr>
                  <th scope="col">{t("额度")}</th>
                  <th scope="col">{t("价格 (BNB)")}</th>
                  <th scope="col">{t("操作")}</th>
                </tr>
              </thead>
              <tbody>
                {quotes.map((quote) => (
                  <tr key={quote.allocation}>
                    <td>{quote.limit.toLocaleString("zh-CN")}</td>
                    <td>{quote.owned ? "—" : formatEther(quote.priceWei)}</td>
                    <td>
                      {quote.owned ? (
                        <Owned>{t("已拥有")}</Owned>
                      ) : (
                        <OrderButton
                          button={ListButton}
                          action={
                            localGame
                              ? junkPurchaseAction(quote.allocation)
                              : undefined
                          }
                          type="button"
                          data-guide-target="buy-junk-tier"
                          onClick={() => handleCopyQuote(quote)}
                        >
                          {t("购买")}
                        </OrderButton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </QuoteTable>
          <CustomQuote>
            <label htmlFor={inputId}>{t("自定义额度")}</label>
            <CustomActions>
              <LimitInput
                id={inputId}
                type="number"
                inputMode="numeric"
                placeholder={t("输入目标总额度")}
                min={(currentAllocation + 1) * JUNK_LIMIT_STEP}
                max={maxAllocation * JUNK_LIMIT_STEP}
                step={JUNK_LIMIT_STEP}
                value={customLimit}
                disabled={
                  currentAllocation >= maxAllocation || (localGame && !!pending)
                }
                aria-describedby={feedbackId}
                aria-invalid={Boolean(customError)}
                onChange={(event) => setCustomLimit(event.currentTarget.value)}
              />
              <OrderButton
                button={ListButton}
                action={
                  localGame && customQuote
                    ? junkPurchaseAction(customQuote.allocation, true)
                    : undefined
                }
                type="button"
                aria-label={t("购买自定义额度")}
                data-guide-target="buy-junk-tier"
                disabled={!customQuote}
                onClick={() => {
                  if (customQuote) handleCopyQuote(customQuote, true);
                }}
              >
                {t("购买")}
              </OrderButton>
            </CustomActions>
            <QuoteFeedback
              id={feedbackId}
              role="status"
              $invalid={Boolean(customError)}
            >
              {customQuote ? (
                <>
                  {t("需支付")}{" "}
                  <strong>{formatEther(customQuote.priceWei)} BNB</strong>
                </>
              ) : (
                (customError ?? t("输入购买后的总额度，须为 1,000 的整数倍。"))
              )}
            </QuoteFeedback>
          </CustomQuote>
        </>
      )}
    </GameListPanel>
  );
}
