import { t } from "@frontend/i18n/locale";
import { useState } from "react";
import { encodeFunctionData, parseAbi, parseEther, type Address } from "viem";
import { bsc } from "viem/chains";
import { chain } from "@backend/BrowserWallet/session";
import { identity, localFixtureSend } from "@backend/BrowserWallet/tagai";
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
  "function transfer(address,uint256) returns(bool)",
  "function approve(address,uint256)",
  "function setHandle(address,string)",
  "function mint(uint256) payable returns(uint256)",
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
}: {
  player: Address;
  locker: Address;
  token: Address;
  staked: bigint | null;
  refresh: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function run() {
    if (identity()?.address.toLowerCase() !== player.toLowerCase()) {
      setMessage(t("当前钱包或 World 已变化，请重试"));
      return;
    }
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
      const { nft, registry, owner, id } = await assets(locker, player);
      if (id === undefined) {
        if (!confirm("在本地测试链领取测试币并铸造一枚 NFT？")) return;
        const cost = parseEther("100000");
        await localFixtureSend(
          registry,
          encodeFunctionData({
            abi,
            functionName: "setHandle",
            args: [player, "local"],
          }),
          owner,
        );
        await localFixtureSend(
          token,
          encodeFunctionData({
            abi,
            functionName: "transfer",
            args: [player, cost],
          }),
          owner,
        );
        await signer.send(
          token,
          encodeFunctionData({
            abi,
            functionName: "approve",
            args: [nft, cost],
          }),
        );
        await signer.send(
          nft,
          encodeFunctionData({ abi, functionName: "mint", args: [0n] }),
          parseEther("0.01"),
        );
        setMessage("已铸造，可质押 NFT");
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
      setMessage(String(e).slice(0, 100));
    } finally {
      signer?.close();
      setBusy(false);
      refresh();
    }
  }
  return (
    <>
      <button
        disabled={busy}
        onClick={run}
        style={{
          background: "transparent",
          color: "#8edff3",
          border: 0,
          cursor: "pointer",
        }}
      >
        {busy ? "处理中…" : staked === null ? t("质押 NFT") : t("取回 NFT")}
      </button>
      {message && <small>{message}</small>}
    </>
  );
}
