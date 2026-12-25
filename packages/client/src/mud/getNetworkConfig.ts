/*
 * Network specific configuration for the client.
 * By default connect to the anvil test network.
 *
 */

/*
 * Import the addresses of the World, possibly on multiple chains,
 * from packages/contracts/worlds.json. When the contracts package
 * deploys a new `World`, it updates this file.
 */
// import worlds from "contracts/worlds.json";

/*
 * The supported chains.
 * By default, there are only two chains here:
 */
// import { Entity } from "@latticexyz/recs";
import worldsJson from "contracts/worlds.json";

import { resolveRound } from "./knownRounds";
import { supportedChains } from "./supportedChains";

export type NetworkConfig = Awaited<ReturnType<typeof getNetworkConfig>>;

export const LIVE_WORLDS = worldsJson as Partial<
  Record<string, { address: string; blockNumber?: number }>
>;

export const getWorldFromChainId = (chainId: number) => {
  return LIVE_WORLDS[chainId.toString()];
};

export const getChain = (chainId: number) => {
  const chainIndex = supportedChains.findIndex((c) => c.id === chainId);
  const chain = supportedChains[chainIndex];

  if (!chain) {
    throw new Error(`Chain ${chainId} not supported`);
  }

  return chain;
};

export function getNetworkConfig() {
  const params = new URLSearchParams(window.location.search);

  /*
   * The chain ID is the first item available from this list:
   * 1. chainId query parameter
   * 2. chainid query parameter
   * 3. The VITE_CHAIN_ID environment variable set when the
   *    vite dev server was started or client was built
   * 4. The default, 31337 (anvil)
   */

  const chainId = Number(
    params.get("chainId") || import.meta.env.VITE_CHAIN_ID || 31337,
  );

  /*
   * Find the chain (unless it isn't in the list of supported chains).
   */
  const chain = getChain(chainId);

  if (!chain) {
    throw new Error(`Chain ${chainId} not found`);
  }

  /*
   * Get the address of the World. If you want to use a
   * different address than the one in worlds.json,
   * provide it as worldAddress in the query string.
   */
  const world = getWorldFromChainId(chain.id);
  const liveAddress =
    import.meta.env.VITE_LOCAL_WORLD ||
    params.get("worldAddress") ||
    world?.address;
  if (!liveAddress) {
    throw new Error(
      `No world address found for chain ${chainId}. Did you run \`mud deploy\`?`,
    );
  }

  /*
   * 主页进入当前局。路径里如果是已知旧局，就按那一局的 World 和起始块同步，
   * 方便取出 NFT、领奖等收尾操作。
   */
  const localInitialBlock = import.meta.env.VITE_LOCAL_WORLD
    ? import.meta.env.VITE_LOCAL_INITIAL_BLOCK
    : undefined;
  const liveBlock =
    localInitialBlock !== undefined
      ? Number(localInitialBlock)
      : world?.blockNumber;
  const selected = resolveRound({
    chainId: chain.id,
    pathname: window.location.pathname,
    live: { address: liveAddress, blockNumber: liveBlock },
  });
  const worldAddress = selected.address;

  /*
   * MUD clients use events to synchronize the database, meaning
   * they need to look as far back as when the World was started.
   * The block number for the World start can be specified either
   * on the URL (as initialBlockNumber) or in the worlds.json
   * file. If neither has it, it starts at the first block, zero.
   */
  const initialBlockNumber = params.has("initialBlockNumber")
    ? Number(params.get("initialBlockNumber"))
    : (selected.blockNumber ?? -1); // -1 will attempt to find the block number from RPC

  return {
    clock: {
      period: 1000,
      initialTime: 0,
      syncInterval: 2000,
    },
    provider: {
      chainId,
      // VITE_DEFAULT_RPC wins in prod so we can avoid getLogs-hostile public seeds.
      jsonRpcUrl:
        (import.meta.env.VITE_LOCAL_WORLD
          ? import.meta.env.VITE_DEFAULT_RPC
          : params.get("rpc")) ??
        (import.meta.env.VITE_DEFAULT_RPC as string | undefined) ??
        chain.rpcUrls.default.http[0],
      wsRpcUrl: params.get("wsRpc") ?? chain.rpcUrls.default.webSocket?.[0],
    },
    chainId,
    faucetServiceUrl: params.get("faucet") ?? chain.faucetUrl,
    worldAddress,
    initialBlockNumber,
    // Keep browser caches enabled in production; full RPC resync every visit is too slow on BSC.
    disableCache: false,
    chain,
    indexerUrl: import.meta.env.VITE_LOCAL_WORLD
      ? undefined
      : (params.get("indexerUrl") ??
        import.meta.env.VITE_INDEXER_URL ??
        chain.indexerUrl),
  };
}
