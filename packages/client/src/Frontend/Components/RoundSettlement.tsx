import {
  artifactActionKey,
  moveArtifactWithMainWallet,
} from "@backend/BrowserWallet/assetWalletActions";
import { mainWalletAction } from "@backend/BrowserWallet/mainWalletActions";
import { roundWorld } from "@backend/BrowserWallet/tagai";
import type { ArtifactPosition } from "@backend/GameLogic/artifactReads";
import { t } from "@frontend/i18n/locale";
import { useComponentValue } from "@latticexyz/react";
import { singletonEntity } from "@latticexyz/store-sync/recs";
import { useMUD } from "@mud/MUDContext";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import styled from "styled-components";
import { type Address, formatUnits, zeroAddress } from "viem";

import {
  readRewardClaimQuote,
  type RewardClaimKind,
  sendRewardClaim,
} from "./claimRewardOrder";
import {
  type GameAccountSnapshot,
  readGameAccountSnapshot,
} from "./gameAccountSnapshot";
import { LocalStake } from "./LocalStake";
import { OrderButton } from "./OrderSpinner";
import { RetiredProxies } from "./RetiredProxies";
import { claimableArtifacts, settlementPositions } from "./settledArtifacts";
import { WalletActionDialog } from "./WalletActionDialog";

const Assets = styled.div`
  display: grid;
  gap: 16px;
  overflow-wrap: anywhere;
  section {
    display: grid;
    gap: 10px;
    padding: 14px;
    border: 1px solid #384963;
    border-radius: 10px;
    background: #101b33;
  }
  header,
  article {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
  }
  button,
  input {
    padding: 7px 12px;
    border: 1px solid #485776;
    border-radius: 6px;
    color: inherit;
    background: #192540;
    font: inherit;
  }
  button {
    cursor: pointer;
    color: #a0f4ec;
  }
  button:disabled {
    opacity: 0.55;
    cursor: default;
  }
  small {
    color: #c1d2ea;
  }
  [role="alert"] {
    color: #ffc190;
  }
`;

export function RoundSettlement({
  player,
  ended,
  onClose,
}: {
  player: Address;
  ended: boolean;
  onClose: () => void;
}) {
  const {
    components,
    network: { publicClient, worldAddress },
  } = useMUD();
  const config = useComponentValue(components.DFXStarConfig, singletonEntity);
  const pass = useComponentValue(components.GamePassNFT, singletonEntity);
  const [wallet, setWallet] = useState<GameAccountSnapshot>();
  const [items, setItems] = useState<ArtifactPosition[]>();
  const [walletFailed, setWalletFailed] = useState(false);
  const [artifactFailed, setArtifactFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [revision, refresh] = useState(0);
  const reload = () => refresh((value) => value + 1);
  const locker = pass?.addr;
  const token = config?.paymentToken;
  const pool = config?.scoreStakingPool;
  const community = config?.community;
  useEffect(() => {
    let active = true;
    setWallet(undefined);
    setWalletFailed(false);
    void readGameAccountSnapshot(publicClient, player, {
      locker,
      aipro: token,
      pool,
      community,
    })
      .then((result) => {
        if (active) setWallet(result);
      })
      .catch(() => {
        if (active) setWalletFailed(true);
      });
    return () => {
      active = false;
    };
  }, [player, publicClient, locker, token, pool, community, revision]);
  useEffect(() => {
    if (!ended) return;
    let active = true;
    setItems(undefined);
    setArtifactFailed(false);
    async function load() {
      const rows = await claimableArtifacts(
        publicClient,
        worldAddress as Address,
        player,
        settlementPositions(components, player),
      );
      if (active) setItems(rows);
    }
    void load().catch(() => {
      if (active) setArtifactFailed(true);
    });
    return () => {
      active = false;
    };
  }, [player, ended, components, publicClient, worldAddress, revision]);

  async function run(action: () => Promise<unknown>) {
    setMessage("");
    try {
      await action();
      setMessage(t("链上已确认"));
      reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  }

  function claim(kind: RewardClaimKind) {
    const action = "claim-reward:" + kind;
    return mainWalletAction(action, worldAddress, player, async (signer) => {
      const quote = await readRewardClaimQuote(publicClient, {
        kind,
        worldAddress: roundWorld,
        account: player,
      });
      return sendRewardClaim(signer, kind, quote);
    });
  }

  const id = wallet?.stakedNftId;
  const reward = wallet?.reward;
  const balances = [
    ["game", t("游戏奖励"), reward?.game],
    ["community", t("社区奖励"), reward?.communityPending],
  ] as const;
  return createPortal(
    <WalletActionDialog
      wide
      title={ended ? t("本局已结束 · 取回资产") : t("游戏暂停中 · 我的资产")}
      onClose={onClose}
    >
      <Assets>
        <header>
          <div>
            {t("TagAI 主钱包")}
            <br />
            <code>{player}</code>
          </div>
          <button type="button" onClick={reload}>
            {t("刷新余额")}
          </button>
        </header>
        <section>
          <strong>{t("矿池资格 NFT")}</strong>
          {walletFailed && <small role="alert">{t("暂时无法读取")}</small>}
          {!walletFailed && id === undefined && (
            <small>{wallet ? t("本局配置不完整") : t("读取中…")}</small>
          )}
          {id === null && <small>{t("未质押")}</small>}
          {typeof id === "bigint" && locker && (
            <article>
              <span>#{String(id)}</span>
              <LocalStake
                key={String(id)}
                player={player}
                locker={locker as Address}
                token={(token ?? zeroAddress) as Address}
                staked={id}
                refresh={reload}
              />
            </article>
          )}
        </section>
        <section>
          {balances.map(([kind, label, amount]) => (
            <article key={kind}>
              <span>{label}</span>
              <span>
                {amount === undefined
                  ? "—"
                  : formatUnits(amount, wallet?.aipro?.decimals ?? 18)}{" "}
                {wallet?.aipro?.symbol}
              </span>
              <OrderButton
                type="button"
                action={"claim-reward:" + kind}
                disabled={!amount}
                onClick={() => void run(() => claim(kind))}
              >
                {t("领取")}
              </OrderButton>
            </article>
          ))}
        </section>
        {ended && (
          <section>
            <strong>{t("取回神器 NFT")}</strong>
            {artifactFailed && (
              <small role="alert">{t("无法核对神器归属")}</small>
            )}
            {!artifactFailed && !items && <small>{t("核对中…")}</small>}
            {items?.length === 0 && <small>{t("暂无可取回的神器")}</small>}
            {items?.map((position) => (
              <article key={String(position.artifactId)}>
                <span>#{String(position.artifactId)}</span>
                <OrderButton
                  type="button"
                  action={artifactActionKey("claim", position.artifactId)}
                  onClick={() =>
                    void run(() =>
                      moveArtifactWithMainWallet(
                        "claim",
                        worldAddress,
                        player,
                        position,
                      ),
                    )
                  }
                >
                  {t("取回 NFT")}
                </OrderButton>
              </article>
            ))}
          </section>
        )}
        {message && <small role="status">{message}</small>}
        <RetiredProxies player={player} includeCurrent />
      </Assets>
    </WalletActionDialog>,
    document.body,
  );
}
