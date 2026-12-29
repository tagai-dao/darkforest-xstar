import { t } from "@frontend/i18n/locale";
import { resourceToHex } from "@latticexyz/common";
import { type Address, type Hex, keccak256, parseAbi } from "viem";
import { bsc } from "viem/chains";

import type { chain } from "./session";

const recordAbi = parseAbi([
  "function getRecord(bytes32,bytes32[]) view returns (bytes,bytes32,bytes)",
]);
export const worldRecord = (
  world: Address,
  table: string,
  keys: Hex[] = [],
  namespace = "df",
) =>
  ({
    address: world,
    abi: recordAbi,
    functionName: "getRecord",
    args: [resourceToHex({ type: "table", namespace, name: table }), keys],
  }) as const;

const balanceAbi = parseAbi([
  "function getEthBalance(address) view returns (uint256)",
]);
export const nativeBalance = (account: Address) =>
  ({
    address: bsc.contracts.multicall3.address,
    abi: balanceAbi,
    functionName: "getEthBalance",
    args: [account],
  }) as const;

export async function verifiedMulticall(
  client: Pick<typeof chain, "getCode">,
  blockNumber: bigint,
) {
  const multicallAddress = bsc.contracts.multicall3.address;
  const code = await client.getCode({ address: multicallAddress, blockNumber });
  if (
    !code ||
    keccak256(code) !==
      "0xd5c15df687b16f2ff992fc8d767b4216323184a2bbc6ee2f9c398c318e770891"
  )
    throw Error(t("Multicall3 校验失败"));
  return {
    blockNumber,
    multicallAddress,
    allowFailure: false,
    batchSize: 0,
  } as const;
}
