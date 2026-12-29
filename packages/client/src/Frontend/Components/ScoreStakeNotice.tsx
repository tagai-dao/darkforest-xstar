import { LocalStake } from "./LocalStake";
import { t } from "@frontend/i18n/locale";
import { useComponentValue } from "@latticexyz/react";
import { singletonEntity } from "@latticexyz/store-sync/recs";
import { useMUD } from "@mud/MUDContext";
import { useEffect, useState } from "react";
import { type Address, zeroAddress } from "viem";

import styled from "styled-components";
import { useUIManager } from "../Utils/AppHooks";

import { readNftAction } from "./nftAction";

const Notice = styled.div`
  margin: 5px 0;
  padding: 6px 0;
  border-block: 1px solid #31545b;
  color: #f4d59c;
  font: 12px/1.45 system-ui;
  div {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 5px;
    margin-top: 5px;
  }
  && button {
    font: inherit;
    color: #9ef3e6;
    cursor: pointer;
    border: 1px solid #47827f;
    background: #143745;
    border-radius: 4px;
    padding: 2px 6px;
  }
`;

export function ScoreStakeNotice() {
  const {
    network: { publicClient, worldAddress },
    components: { GamePassNFT, GameEnded, DFXStarConfig },
  } = useMUD();
  const token = useComponentValue(DFXStarConfig, singletonEntity)
    ?.paymentToken as Address | undefined;
  const ended = useComponentValue(GameEnded, singletonEntity)?.ended;
  const locker = useComponentValue(GamePassNFT, singletonEntity)?.addr as
    | Address
    | undefined;
  const player = useUIManager().getAccount()?.toLowerCase() as
    | Address
    | undefined;
  const [status, setStatus] = useState<{
    key: string;
    action: Awaited<ReturnType<typeof readNftAction>> | "error";
  }>();
  const key = [worldAddress, locker, player, publicClient.uid].join(":");
  useEffect(() => {
    if (ended || !player || !locker || locker === zeroAddress) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const action = await readNftAction(publicClient, locker, player);
        if (live) setStatus({ key, action });
      } catch (error) {
        if (live) {
          console.error("NFT status Multicall3 failed", error);
          setStatus({ key, action: "error" });
        }
      }
      if (live) timer = setTimeout(refresh, 10000);
    };
    void refresh();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [ended, key, locker, player, publicClient]);
  if (ended || !player || !locker || status?.key !== key) return null;
  if (status.action === "error")
    return <small role="alert">{t("NFT 状态读取失败，正在重试")}</small>;
  if (status.action === "staked") return null;
  const action = status.action;

  return (
    <Notice>
      <span role="status">
        {t(
          "当前积分仅计入游戏。质押 NFT 后，全部积分立即入池。取回后停止新增奖励，已赚奖励保留。",
        )}
      </span>
      <div>
        {token && token !== zeroAddress ? (
          <LocalStake
            player={player}
            locker={locker}
            token={token}
            staked={null}
            purchase={action === "buy"}
            refresh={() => {}}
          />
        ) : (
          <small>{t("链上 DFXStar 配置未完成")}</small>
        )}
      </div>
    </Notice>
  );
}
