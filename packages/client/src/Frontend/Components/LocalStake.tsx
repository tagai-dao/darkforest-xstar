import styled from "styled-components";
import { WalletActionDialog } from "./WalletActionDialog";
import { beginAction } from "@backend/BrowserWallet/pending";
import { OrderButton } from "./OrderSpinner";
import {
  buySeasonNft,
  quoteSeasonNft,
} from "@backend/BrowserWallet/assetWalletActions";
import { t } from "@frontend/i18n/locale";
import { useRef, useState } from "react";
import { encodeFunctionData, formatEther, parseAbi, type Address } from "viem";
import { bsc } from "viem/chains";
import { chain } from "@backend/BrowserWallet/session";
import { identity } from "@backend/BrowserWallet/tagai";
import {
  openGameSigner,
  type GameSigner,
} from "@backend/BrowserWallet/spawnSigner";
const abi = parseAbi([
  "function nft() view returns(address)",
  "function handleRegistry() view returns(address)",
  "function owner() view returns(address)",
  "function balanceOf(address) view returns(uint256)",
  "function tokenOfOwnerByIndex(address,uint256) view returns(uint256)",
  "function approve(address,uint256)",
  "function getApproved(uint256) view returns(address)",
  "function withdraw(uint256)",
  "function stake(uint256,address)",
]);

export async function assets(locker: Address, player: Address, client = chain) {
  const blockNumber = await client.getBlockNumber({ cacheTime: 0 });
  const fixed = {
    blockNumber,
    multicallAddress: bsc.contracts.multicall3.address,
    allowFailure: false,
  } as const;
  const [nft, registry] = await client.multicall({
    ...fixed,
    contracts: [
      { address: locker, abi, functionName: "nft" },
      { address: locker, abi, functionName: "handleRegistry" },
    ],
  });
  const [owner, count] = await client.multicall({
    ...fixed,
    contracts: [
      { address: nft, abi, functionName: "owner" },
      { address: nft, abi, functionName: "balanceOf", args: [player] },
    ],
  });
  if (!count) return { nft, registry, owner };
  const [id] = await client.multicall({
    ...fixed,
    contracts: [
      {
        address: nft,
        abi,
        functionName: "tokenOfOwnerByIndex",
        args: [player, 0n],
      },
    ],
  });
  return { nft, registry, owner, id };
}

const Payment = styled.dl`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 8px 16px;
  margin: 0 0 14px;
  padding: 12px;
  border: 1px solid #314862;
  border-radius: 6px;

  dd {
    margin: 0;
    text-align: right;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
`;

const DialogActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 16px;
`;

const DialogButton = styled.button`
  padding: 6px 14px;
  border: 1px solid #42617a;
  border-radius: 6px;
  color: inherit;
  background: #182c41;
  font: inherit;
  cursor: pointer;
`;

const ConfirmButton = styled(DialogButton)`
  background: #8ce7f5;
  color: #081b29;
  font-weight: 650;

  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
`;

type NftConfirmation =
  | {
      kind: "buy";
      nft: Address;
      registry: Address;
      quote: Awaited<ReturnType<typeof quoteSeasonNft>>;
    }
  | { kind: "stake"; nft: Address; id: bigint }
  | { kind: "withdraw"; id: bigint };

export function LocalStake({
  player,
  locker,
  token,
  staked,
  refresh,
  purchase = false,
}: {
  player: Address;
  locker: Address;
  token: Address;
  staked: bigint | null;
  refresh: () => void;
  purchase?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const action =
    staked !== null ? "unlock-nft" : purchase ? "buy-nft" : "stake-nft";
  const [confirmation, setConfirmation] = useState<NftConfirmation>();
  const cancelButton = useRef<HTMLButtonElement>(null);
  async function run(confirmed?: NftConfirmation) {
    if (identity()?.address.toLowerCase() !== player.toLowerCase()) {
      setConfirmation(undefined);
      setMessage(t("当前钱包或 World 已变化，请重试"));
      return;
    }
    const release = beginAction(action);
    if (!release) return;
    setBusy(true);
    setMessage(confirmed ? t("正在等待钱包签名…") : t("正在报价…"));
    let signer: GameSigner | undefined;
    try {
      if (!confirmed) {
        if (staked !== null) {
          setConfirmation({ kind: "withdraw", id: staked });
          setMessage("");
          return;
        }
        const { nft, registry, id } = await assets(locker, player);
        if (id !== undefined) {
          setConfirmation({ kind: "stake", nft, id });
          setMessage("");
          return;
        }
        const quote = await quoteSeasonNft(player, nft, registry, token);
        setConfirmation({ kind: "buy", nft, registry, quote });
        setMessage("");
        return;
      }

      setConfirmation(undefined);
      signer = openGameSigner(player);
      if (confirmed.kind === "withdraw") {
        await signer.send(
          locker,
          encodeFunctionData({
            abi,
            functionName: "withdraw",
            args: [confirmed.id],
          }),
        );
        setMessage(t("已取回"));
      } else if (confirmed.kind === "buy") {
        await buySeasonNft(
          signer,
          player,
          confirmed.nft,
          confirmed.registry,
          token,
          confirmed.quote,
        );
        setMessage(t("已购买，可质押 NFT"));
      } else {
        const approved = await chain.readContract({
          address: confirmed.nft,
          abi,
          functionName: "getApproved",
          args: [confirmed.id],
        });
        if (approved.toLowerCase() !== locker.toLowerCase()) {
          await signer.send(
            confirmed.nft,
            encodeFunctionData({
              abi,
              functionName: "approve",
              args: [locker, confirmed.id],
            }),
          );
        }
        await signer.send(
          locker,
          encodeFunctionData({
            abi,
            functionName: "stake",
            args: [confirmed.id, player],
          }),
        );
        setMessage(t("已质押"));
      }
    } catch (error) {
      setMessage(
        (error instanceof Error ? error.message : String(error)).slice(0, 100),
      );
    } finally {
      signer?.close();
      release();
      setBusy(false);
      if (confirmed) refresh();
    }
  }
  const title =
    confirmation?.kind === "buy"
      ? confirmation.quote.mint
        ? t("铸造 NFT")
        : t("购买 NFT")
      : confirmation?.kind === "stake"
        ? t("质押 NFT")
        : t("取回 NFT");
  return (
    <>
      <OrderButton
        action={action}
        disabled={busy || !!confirmation}
        onClick={() => void run()}
        style={{
          background: "transparent",
          color: "#8edff3",
          border: 0,
          cursor: "pointer",
        }}
      >
        {staked === null
          ? purchase
            ? t("购买 NFT")
            : t("质押 NFT")
          : t("取回 NFT")}
      </OrderButton>
      {message && <small role="status">{message}</small>}
      {confirmation && (
        <WalletActionDialog
          title={title}
          initialFocus={cancelButton}
          onClose={() => setConfirmation(undefined)}
        >
          {confirmation.kind === "buy" ? (
            <>
              <Payment>
                <dt>{t("支付金额")}</dt>
                <dd>{formatEther(confirmation.quote.cost)} AIPRO</dd>
                <dt>{t("合约费用")}</dt>
                <dd>{formatEther(confirmation.quote.fee)} BNB</dd>
              </Payment>
              <p>{t("钱包会显示本次交易的 Gas 费。")}</p>
            </>
          ) : (
            <p>
              NFT #{confirmation.id.toString()} ·{" "}
              {confirmation.kind === "stake"
                ? t("你的当前积分将立即入池。")
                : t("矿池份额将清零，已赚奖励保留。")}
            </p>
          )}
          <DialogActions>
            <DialogButton
              type="button"
              ref={cancelButton}
              onClick={() => setConfirmation(undefined)}
            >
              {t("取消")}
            </DialogButton>
            <OrderButton
              button={ConfirmButton}
              type="button"
              action={action}
              disabled={busy}
              onClick={() => void run(confirmation)}
            >
              {t("确认签名")}
            </OrderButton>
          </DialogActions>
        </WalletActionDialog>
      )}
    </>
  );
}
