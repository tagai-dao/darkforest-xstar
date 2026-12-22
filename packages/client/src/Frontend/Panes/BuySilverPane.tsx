import { OrderSpinner } from "../Components/OrderSpinner";
import { usePendingOrder } from "../Utils/useBrowserMode";
import {
  buySilverWithMainWallet,
  handleMainWalletError,
  silverPurchaseAction,
} from "@backend/BrowserWallet/mainWalletActions";
import { localGame } from "@backend/BrowserWallet/tagai";
import { EMPTY_ADDRESS } from "@df/constants";
import { quoteSilverPurchase } from "@df/silverMarket";
import type { Planet } from "@df/types";
import { PlanetType } from "@df/types";
import { t } from "@frontend/i18n/locale";
import { useComponentValue } from "@latticexyz/react";
import { singletonEntity } from "@latticexyz/store-sync/recs";
import { useMUD } from "@mud/MUDContext";
import React, { useEffect, useMemo, useState } from "react";
import styled from "styled-components";
import { readSilverPoolState } from "./silverPoolState";
import { type Address, zeroAddress } from "viem";

import {
  copyText,
  formatBuySilverOrder,
} from "../../Backend/GameLogic/moveOrder";
import type { Wrapper } from "../../Backend/Utils/Wrapper";
import { Red, Text } from "../Components/Text";
import dfstyles from "../Styles/dfstyles";
import { useAccount, useUIManager } from "../Utils/AppHooks";
import UIEmitter, { UIEmitterEvent } from "../Utils/UIEmitter";

const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
  padding: 10px;
  border: 1px solid ${dfstyles.colors.border};
  border-radius: 6px;
  background: ${dfstyles.colors.backgrounddark};
`;

const SilverTiers = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
`;

const SilverTierButton = styled.button`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  min-width: 0;
  padding: 8px;
  color: ${dfstyles.colors.text};
  background: transparent;
  border: 1px solid ${dfstyles.colors.border};
  border-radius: ${dfstyles.borderRadius};
  cursor: pointer;
  text-align: left;

  &:hover:not(:disabled) {
    border-color: ${dfstyles.colors.dfblue};
  }

  &:disabled {
    color: ${dfstyles.colors.subtext};
    cursor: default;
  }
`;

const SilverTierAmount = styled.span`
  font-size: 15px;
  font-weight: 700;
  line-height: 1.2;
`;

const SilverTierCost = styled.span`
  font-size: 11px;
  line-height: 1.3;
  color: ${dfstyles.colors.dfblue};

  ${SilverTierButton}:disabled & {
    color: ${dfstyles.colors.subtext};
  }
`;

type Props = {
  planetWrapper: Wrapper<Planet | undefined>;
};

export function BuySilverPane({
  planetWrapper,
}: Props): React.ReactElement | null {
  const pending = usePendingOrder();
  const uiManager = useUIManager();
  const gameManager = uiManager.getGameManager();
  const account = useAccount(uiManager);

  const {
    network: { publicClient: mudClient, worldAddress: syncedWorldAddress },
    components: { DFXStarConfig, SilverFrontier, SilverPrice },
  } = useMUD();
  const worldAddress = gameManager.getContractAddress();
  const isSyncedWorld =
    worldAddress.toLowerCase() === syncedWorldAddress.toLowerCase();

  const dfxConfig = useComponentValue(DFXStarConfig, singletonEntity);
  const frontier =
    useComponentValue(SilverFrontier, singletonEntity)?.level ?? 0;
  const bps =
    useComponentValue(SilverPrice, singletonEntity)?.silverPriceBps ?? 0;

  const [totalStaked, setTotalStaked] = useState<bigint | null>(null);
  const [tokenSymbol, setTokenSymbol] = useState("TOKEN");

  const planet = planetWrapper.value;
  const paymentToken = dfxConfig?.paymentToken as Address | undefined;
  const buySilverSpender = dfxConfig?.buySilverSystem as Address | undefined;
  const pool = dfxConfig?.scoreStakingPool as Address | undefined;

  const level = planet?.planetLevel ?? 0;
  const tiers = useMemo(() => {
    return [0, 1, 2, 3].flatMap((tier) => {
      const quote = quoteSilverPurchase(level, tier, frontier, bps);
      if (!quote) return [];
      return [
        {
          tier,
          price: quote.priceWei,
          silver: quote.silverDisplay,
          priceLabel: quote.priceWhole.toLocaleString(),
          percent: quote.percent,
        },
      ];
    });
  }, [frontier, level, bps]);

  useEffect(() => {
    if (
      !pool ||
      pool === zeroAddress ||
      !paymentToken ||
      paymentToken === zeroAddress
    )
      return;
    let cancelled = false;
    const refresh = async () => {
      const { total, symbol } = await readSilverPoolState(
        mudClient,
        pool,
        paymentToken,
      );
      if (!cancelled) {
        setTotalStaked(total);
        setTokenSymbol(symbol);
      }
    };
    const poll = () =>
      refresh().catch(() => {
        if (!cancelled) setTotalStaked(null);
      });
    void poll();
    const timer = setInterval(poll, 15000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [mudClient, pool, paymentToken]);

  const junkReady =
    planet &&
    planet.junkOwner === account &&
    planet.addJunkTick > 0 &&
    planet.owner === account;

  const canShow =
    isSyncedWorld &&
    planet &&
    !planet.destroyed &&
    !planet.frozen &&
    planet.planetType !== PlanetType.TRADING_POST &&
    junkReady &&
    paymentToken &&
    paymentToken !== EMPTY_ADDRESS &&
    buySilverSpender &&
    buySilverSpender !== EMPTY_ADDRESS;

  if (!canShow) {
    return null;
  }

  if (level < 1) {
    return (
      <Container>
        <Text>{t("购银（DFXStar）")}</Text>
        <Text>{t("0 级星球没有购银档位。")}</Text>
      </Container>
    );
  }

  const stakingActive = totalStaked !== null && totalStaked > 0n;
  const configReady = Boolean(
    pool && pool !== zeroAddress && tiers.length === 4,
  );
  const pricePercent = tiers[0]?.percent ?? 100;

  const copyTier = (tier: number, price: bigint, silver: number) => {
    if (!planet || !paymentToken || !buySilverSpender) return;
    if (planet.silver + silver > planet.silverCap) return;
    const quote = quoteSilverPurchase(level, tier, frontier, bps);
    if (!quote || quote.priceWei !== price) return;
    const input = {
      deadline: gameManager.getSilverPurchaseDeadline(),
      chainId: mudClient.chain.id,
      worldAddress,
      planetId: planet.locationId,
      tier,
      priceWhole: quote.priceWhole,
      priceWei: quote.priceWei,
      silverDisplay: quote.silverDisplay,
      paymentToken,
      buySilverSystem: buySilverSpender,
      entryFeeWei: gameManager.getTransactionFee(),
    };
    if (localGame) {
      void buySilverWithMainWallet(account, input).catch(handleMainWalletError);
      return;
    }
    const text = formatBuySilverOrder(input);
    void copyText(text).then((copied) => {
      UIEmitter.getInstance().emit(UIEmitterEvent.MoveOrderCopied, {
        text,
        copied,
        label: t("已复制购银单，直接粘贴给 agent"),
      });
    });
  };

  return (
    <Container>
      <Text>{t("购银（DFXStar）")}</Text>
      {configReady && (
        <Text>
          {t("全局倍率 {0}% · 进度系数 {1}%", bps / 100, pricePercent)}
        </Text>
      )}
      <Text>{t("报价有效期 5 分钟，涨价取消，降价按低价成交。")}</Text>
      {!configReady ? <Red>{t("链上 DFXStar 配置未完成")}</Red> : null}
      <Text>
        {totalStaked === null
          ? t("正在核对矿池状态")
          : stakingActive
            ? t(
                "销毁 {0}%，其余分给矿池质押者",
                Number(dfxConfig?.burnBps) / 100,
              )
            : t("当前矿池无人质押，购银款将全额注入 Nutbox 社区。")}
      </Text>
      <SilverTiers>
        {tiers.map(({ tier, price, silver, priceLabel }) => {
          const overCap = planet.silver + silver > planet.silverCap;
          const disabled =
            totalStaked === null ||
            !configReady ||
            overCap ||
            (localGame && !!pending);
          const loading =
            localGame &&
            pending === silverPurchaseAction(planet.locationId, tier);
          return (
            <SilverTierButton
              key={tier}
              type="button"
              disabled={disabled}
              aria-busy={loading}
              title={
                overCap ? t("容量不足") : localGame ? t("购买") : t("复制购买")
              }
              onClick={() => copyTier(tier, price, silver)}
            >
              <SilverTierAmount>
                {silver.toLocaleString()} {t("银")}
              </SilverTierAmount>
              <SilverTierCost>
                {loading ? (
                  <OrderSpinner />
                ) : (
                  <>
                    {priceLabel} {tokenSymbol}
                  </>
                )}
              </SilverTierCost>
            </SilverTierButton>
          );
        })}
      </SilverTiers>
    </Container>
  );
}
