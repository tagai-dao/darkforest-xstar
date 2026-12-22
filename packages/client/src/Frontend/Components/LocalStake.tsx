import { beginAction } from "@backend/BrowserWallet/pending";
import { OrderButton } from "./OrderSpinner";
import { buySeasonNft } from "@backend/BrowserWallet/assetWalletActions";
import { t } from "@frontend/i18n/locale";
import { useState } from "react";
import { encodeFunctionData, parseAbi, type Address } from "viem";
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
  async function run() {
    if (identity()?.address.toLowerCase() !== player.toLowerCase()) {
      setMessage(t("当前钱包或 World 已变化，请重试"));
      return;
    }
    const release = beginAction(action);
    if (!release) return;
    setBusy(true);
    setMessage("");
    let signer: GameSigner | undefined;
    try {
      signer = openGameSigner(player);
      if (staked !== null) {
        if (
          !confirm("取回 NFT #" + staked + "？矿池份额将清零，已赚奖励保留。")
        )
          return;
        await signer.send(
          locker,
          encodeFunctionData({ abi, functionName: "withdraw", args: [staked] }),
        );
        setMessage("已取回");
        return;
      }
      const { nft, registry, id } = await assets(locker, player);
      if (id === undefined) {
        if (await buySeasonNft(signer, player, nft, registry, token))
          setMessage("已购买，可质押 NFT");
        return;
      }
      if (
        !confirm(t("确认质押 NFT #{0}？你的当前积分将立即入池。", String(id)))
      )
        return;
      await signer.send(
        nft,
        encodeFunctionData({
          abi,
          functionName: "approve",
          args: [locker, id],
        }),
      );
      await signer.send(
        locker,
        encodeFunctionData({
          abi,
          functionName: "stake",
          args: [id, player],
        }),
      );
      setMessage("已质押");
    } catch (e) {
      setMessage((e instanceof Error ? e.message : String(e)).slice(0, 100));
    } finally {
      signer?.close();
      release();
      setBusy(false);
      refresh();
    }
  }
  return (
    <>
      <OrderButton
        action={action}
        disabled={busy}
        onClick={run}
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
      {message && <small>{message}</small>}
    </>
  );
}
