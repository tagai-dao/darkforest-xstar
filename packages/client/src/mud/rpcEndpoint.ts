import {
  type Address,
  createPublicClient,
  fallback,
  http,
  type Transport,
} from "viem";

/** 按链分开保存，本地测试链和正式链互不影响。 */
const storageKey = (chainId: number) => `dfp.rpc.${chainId}`;

/** 玩家自己填的节点。没填过，或浏览器禁用了本地存储时返回 undefined。 */
export function savedRpc(chainId: number): string | undefined {
  try {
    return window.localStorage.getItem(storageKey(chainId)) || undefined;
  } catch {
    return undefined;
  }
}

/** 传 undefined 表示恢复默认节点。重新载入页面后生效。 */
export function saveRpc(chainId: number, url: string | undefined): void {
  if (url) window.localStorage.setItem(storageKey(chainId), url);
  else window.localStorage.removeItem(storageKey(chainId));
}

function hasUrlOverride(): boolean {
  try {
    return new URLSearchParams(window.location.search).has("rpc");
  } catch {
    return false;
  }
}

/**
 * 游戏读链和代理钱包发交易共用的连接。
 * 优先用玩家填的节点；它失效时退回默认节点，避免玩家进不了游戏、也就改不回设置。
 * 地址栏带 ?rpc= 时以地址栏为准。
 */
export function rpcTransport(chainId: number, defaultUrl: string): Transport {
  const custom = hasUrlOverride() ? undefined : savedRpc(chainId);
  return custom
    ? fallback([http(custom, { retryCount: 1 }), http(defaultUrl)])
    : http(defaultUrl);
}

export type RpcProblem = "url" | "unreachable" | "chain" | "world" | "logs";

/** 保存前试连一次。可用时返回 undefined，否则返回具体原因。 */
export async function checkRpc(
  url: string,
  chainId: number,
  world: Address,
): Promise<RpcProblem | undefined> {
  if (!/^https?:$/.test(URL.canParse(url) ? new URL(url).protocol : ""))
    return "url";
  const client = createPublicClient({
    transport: http(url, { retryCount: 0, timeout: 8_000 }),
  });
  try {
    if ((await client.getChainId()) !== chainId) return "chain";
    const code = await client.getCode({ address: world });
    if (!code || code === "0x") return "world";
  } catch {
    return "unreachable";
  }
  // 游戏靠事件日志同步，而不少公共节点会拒绝 eth_getLogs。
  try {
    const latest = await client.getBlockNumber();
    await client.getLogs({
      address: world,
      fromBlock: latest > 100n ? latest - 100n : 0n,
      toBlock: latest,
    });
  } catch {
    return "logs";
  }
  return undefined;
}
