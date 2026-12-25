/*
 * The MUD client code is built on top of viem
 * (https://viem.sh/docs/getting-started.html).
 * This line imports the functions we need from it.
 */

import { transportObserver } from "@latticexyz/common";
import IWorldAbi from "contracts/out/IWorld.sol/IWorld.abi.json";
import {
  type ClientConfig,
  createPublicClient,
  getContract,
  type Hex,
} from "viem";
import { bsc } from "viem/chains";

import { LocalVoyages } from "../Backend/GameLogic/LocalVoyages";
import { getNetworkConfig } from "./getNetworkConfig";
import { rpcTransport } from "./rpcEndpoint";
import { syncGameStore } from "./syncGameStore";
import { world } from "./world";

export type SetupNetworkResult = Awaited<ReturnType<typeof setupNetwork>>;

export async function setupNetwork() {
  const networkConfig = getNetworkConfig();
  const isBsc = networkConfig.chain.id === bsc.id;
  // A local BSC fork can use the same snapshot-only SQLite indexer as BSC.
  const snapshotOnly =
    isBsc ||
    (networkConfig.chain.id === 31337 &&
      import.meta.env.VITE_BSC_FORK === "true");

  /*
   * Create a viem public (read only) client
   * (https://viem.sh/docs/clients/public.html)
   */
  const clientOptions = {
    chain: networkConfig.chain,
    transport: transportObserver(
      rpcTransport(networkConfig.chainId, networkConfig.provider.jsonRpcUrl),
    ),
    pollingInterval: isBsc ? 3000 : 1000,
  } as const satisfies ClientConfig;

  const publicClient = createPublicClient(clientOptions);

  const { components, latestBlock$, storedBlockLogs$, waitForTransaction } =
    await syncGameStore(
      {
        address: networkConfig.worldAddress as Hex,
        publicClient,
        indexerUrl: networkConfig.indexerUrl,
        startBlock: BigInt(networkConfig.initialBlockNumber),
        maxBlockRange: isBsc ? 500n : undefined,
      },
      snapshotOnly,
    );

  const localVoyages = new LocalVoyages(
    `${networkConfig.chain.id}:${networkConfig.worldAddress.toLowerCase()}`,
  );
  const voyageSubscription = storedBlockLogs$.subscribe({
    next: (block) => localVoyages.confirmBlock(block),
    error: (error) => console.error("Unable to reconcile local voyages", error),
  });
  world.registerDisposer(() => voyageSubscription.unsubscribe());

  /*
   * 只读的 World 合约。签名由主钱包或浏览器代理负责，这里不持有任何私钥。
   */
  const worldContract = getContract({
    address: networkConfig.worldAddress as Hex,
    abi: IWorldAbi,
    client: publicClient,
  });

  return {
    world,
    worldAddress: networkConfig.worldAddress,
    components,
    publicClient,
    latestBlock$,
    storedBlockLogs$,
    localVoyages,
    waitForTransaction,
    worldContract,
  };
}
