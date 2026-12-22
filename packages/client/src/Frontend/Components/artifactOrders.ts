import { moveArtifactWithMainWallet } from "@backend/BrowserWallet/assetWalletActions";
import { handleMainWalletError } from "@backend/BrowserWallet/mainWalletActions";
import { localGame } from "@backend/BrowserWallet/tagai";
import { copyWithNotice } from "../Utils/copyNotice";
import type { ArtifactPosition } from "@backend/GameLogic/artifactReads";
import type { Address } from "viem";

import type { OwnedArtifactLine } from "./ownedArtifacts";

type ArtifactAction = "deposit" | "withdraw" | "claim";
export function positionOf(
  row: Pick<OwnedArtifactLine, "id" | "planetId">,
): ArtifactPosition {
  if (
    !row.planetId ||
    !/^([0-9a-f]{1,64})$/i.test(row.planetId) ||
    !/^([0-9a-f]{1,64})$/i.test(row.id)
  )
    throw Error("Invalid artifact position");
  const artifactId = BigInt("0x" + row.id);
  if (!artifactId || artifactId > 0xffffffffn)
    throw Error("Invalid artifact ID");
  return { artifactId, planetHash: BigInt("0x" + row.planetId) };
}

export function artifactOrder(
  action: ArtifactAction,
  chainId: number,
  world: string,
  wallet: string,
  row: Pick<OwnedArtifactLine, "id" | "planetId">,
) {
  const { planetHash, artifactId } = positionOf(row);
  const context = `请使用游戏 Skill 的 artifact-plan.mjs，核对链 ${chainId}、World ${world}、主钱包 ${wallet}、星球哈希 ${planetHash}、神器编号 ${artifactId}。`;
  const request = {
    claim:
      "本局已结束。请按 claim 模式复核 df__finalArtifactOwner 是我的钱包，确认尚未领取后取回神器。",
    deposit:
      "请按 deposit 模式预览存入神器，仅向本局锁定的 Portal 授权这个编号，确认授权生效后再存入。",
    withdraw: `请用主钱包预览从时空裂隙取回神器，禁止使用浏览器代理。\nnode artifact-plan.mjs withdraw ${wallet} ${planetHash} ${artifactId}${chainId === 31337 ? ' --local-world "$LOCAL_WORLD" --rpc "$LOCAL_LOOPBACK_RPC"' : ""}\n`,
  }[action];
  return (
    context +
    request +
    "核对合约与模拟结果，征得我确认后再签名，完成后核对持有人。"
  );
}

export function submitArtifactAction(
  action: ArtifactAction,
  chainId: number,
  world: string,
  wallet: string,
  row: Pick<OwnedArtifactLine, "id" | "planetId">,
  label: string,
  onConfirmed?: () => void,
) {
  if (localGame) {
    void moveArtifactWithMainWallet(action, world, wallet, positionOf(row))
      .then(onConfirmed)
      .catch(handleMainWalletError);
    return;
  }
  void copyWithNotice(
    artifactOrder(action, chainId, world, wallet, row),
    label,
  );
}

export type FinalArtifactLine = OwnedArtifactLine & { claimable?: boolean };
export function settledRows(
  rows: OwnedArtifactLine[],
  owners: Address[],
  wallet: string,
) {
  let i = 0;
  const list: FinalArtifactLine[] = [];
  for (const row of rows) {
    if (!row.planetId) list.push(row);
    else if (owners[i++]?.toLowerCase() === wallet.toLowerCase())
      list.push({ ...row, claimable: true });
  }
  if (i !== owners.length) throw Error("Incomplete artifact settlement");
  return list;
}
