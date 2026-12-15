import { t } from "@frontend/i18n/locale";
/** 购买弹窗里列出的最高档位。档位乘以 1000 就是额度上限，所以这里到 20000 额度。 */
export const JUNK_QUOTE_MAX_ALLOCATION = 20;
export const JUNK_LIMIT_STEP = 1000;

export type JunkTierQuote = {
  /** 档位。链上存的额度上限是档位乘以 1000。 */
  allocation: number;
  /** 买到这一档后的额度上限。 */
  limit: number;
  /** 从当前档升到这一档要付的差价，单位 wei。已拥有的档位是 0。 */
  priceWei: bigint;
  /** 当前档位已经达到或超过这一档，不能再买。 */
  owned: boolean;
};

function quoteJunkTier(
  allocation: number,
  currentAllocation: number,
  currentFee: bigint,
  feeOf: (allocation: number) => bigint,
): JunkTierQuote {
  const owned = allocation <= currentAllocation;
  return {
    allocation,
    limit: allocation * JUNK_LIMIT_STEP,
    owned,
    priceWei: owned ? 0n : feeOf(allocation) - currentFee,
  };
}

export function customJunkQuote(
  input: string,
  currentAllocation: number,
  maxAllocation: number,
  feeOf: (allocation: number) => bigint,
): { quote?: JunkTierQuote; error?: string } {
  if (currentAllocation >= maxAllocation) {
    return { error: t("当前已达到可购买的额度上限。") };
  }
  if (!input) return {};

  const limit = Number(input);
  if (
    !/^\d+$/.test(input) ||
    !Number.isSafeInteger(limit) ||
    limit % JUNK_LIMIT_STEP !== 0
  ) {
    return { error: t("请输入 1,000 的整数倍。") };
  }

  const allocation = limit / JUNK_LIMIT_STEP;
  if (allocation <= currentAllocation) {
    return { error: t("目标额度必须高于当前额度。") };
  }
  if (allocation > maxAllocation) {
    return {
      error: t(
        "最高可购买到 {0} 额度。",
        (maxAllocation * JUNK_LIMIT_STEP).toLocaleString("zh-CN"),
      ),
    };
  }

  const quote = quoteJunkTier(
    allocation,
    currentAllocation,
    feeOf(currentAllocation),
    feeOf,
  );
  if (quote.priceWei < 0n) {
    return { error: t("当前价格配置无法为该额度报价。") };
  }
  return { quote };
}

/**
 * 列出 2 档到最高档的报价。
 * feeOf 给出某一档的累计价格，实际支付的是目标档和当前档累计价格的差。
 */
export function junkTierQuotes(
  currentAllocation: number,
  feeOf: (allocation: number) => bigint,
): JunkTierQuote[] {
  const currentFee = feeOf(currentAllocation);
  return Array.from({ length: JUNK_QUOTE_MAX_ALLOCATION - 1 }, (_, index) =>
    quoteJunkTier(index + 2, currentAllocation, currentFee, feeOf),
  );
}
