import { createPublicClient } from "viem";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { checkRpc, rpcTransport, savedRpc, saveRpc } from "./rpcEndpoint";

const WORLD = "0x0000000000000000000000000000000000000001";
const CUSTOM = "https://custom.example/";
const DEFAULT = "https://default.example/";

type Replies = Record<string, unknown>;

/** 按节点地址模拟 JSON-RPC。没有配置的节点视为断线，没有配置的方法返回错误。 */
function stubNodes(nodes: Record<string, Replies>) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (input: string | Request, init: RequestInit) => {
    const url = typeof input === "string" ? input : input.url;
    calls.push(url);
    const node = nodes[url];
    if (!node) throw new Error("offline");
    const { id, method } = JSON.parse(String(init.body));
    const reply =
      method in node
        ? { result: node[method] }
        : { error: { code: -32005, message: "limit exceeded" } };
    return new Response(JSON.stringify({ jsonrpc: "2.0", id, ...reply }), {
      headers: { "Content-Type": "application/json" },
    });
  });
  return calls;
}

const healthy: Replies = {
  eth_chainId: "0x38",
  eth_getCode: "0x60",
  eth_blockNumber: "0x3e8",
  eth_getLogs: [],
};

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("window", {
    location: { search: "" },
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("saved RPC", () => {
  it("is kept per chain and can be reset", () => {
    saveRpc(56, CUSTOM);
    expect(savedRpc(56)).toBe(CUSTOM);
    expect(savedRpc(31337)).toBeUndefined();
    saveRpc(56, undefined);
    expect(savedRpc(56)).toBeUndefined();
  });

  it("is used first", async () => {
    saveRpc(56, CUSTOM);
    const calls = stubNodes({ [CUSTOM]: healthy, [DEFAULT]: healthy });
    const client = createPublicClient({ transport: rpcTransport(56, DEFAULT) });
    expect(await client.getChainId()).toBe(56);
    expect(calls).toEqual([CUSTOM]);
  });

  it("falls back to the default node when it is down", async () => {
    saveRpc(56, CUSTOM);
    const calls = stubNodes({ [DEFAULT]: healthy });
    const client = createPublicClient({ transport: rpcTransport(56, DEFAULT) });
    expect(await client.getChainId()).toBe(56);
    expect(calls.at(-1)).toBe(DEFAULT);
  });
});

describe("checkRpc", () => {
  it("accepts a node that can run the game", async () => {
    stubNodes({ [CUSTOM]: healthy });
    expect(await checkRpc(CUSTOM, 56, WORLD)).toBeUndefined();
  });

  it("explains why a node cannot be used", async () => {
    const { eth_getLogs: _, ...withoutLogs } = healthy;
    expect(await checkRpc("wss://custom.example", 56, WORLD)).toBe("url");
    expect(await checkRpc("not a url", 56, WORLD)).toBe("url");
    stubNodes({});
    expect(await checkRpc(CUSTOM, 56, WORLD)).toBe("unreachable");
    stubNodes({ [CUSTOM]: { ...healthy, eth_chainId: "0x1" } });
    expect(await checkRpc(CUSTOM, 56, WORLD)).toBe("chain");
    stubNodes({ [CUSTOM]: { ...healthy, eth_getCode: "0x" } });
    expect(await checkRpc(CUSTOM, 56, WORLD)).toBe("world");
    stubNodes({ [CUSTOM]: withoutLogs });
    expect(await checkRpc(CUSTOM, 56, WORLD)).toBe("logs");
  });
});
