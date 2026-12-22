import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { openSpawnSigner } from "./spawnSigner";

const fixture = vi.hoisted(() => ({
  player: "0x1111111111111111111111111111111111111111" as const,
  world: "0x2222222222222222222222222222222222222222" as const,
  hash: "0x" + "a".repeat(64),
  block: "0x" + "b".repeat(64),
  data: "0x12345678" as const,
  walletType: "injected" as "injected" | "privy",
  sent: { to: "0x2222222222222222222222222222222222222222", value: 0n },
}));
vi.mock("./tagai", () => ({
  localGame: true,
  roundWorld: fixture.world,
  identity: () => ({ address: fixture.player, walletType: fixture.walletType }),
}));
vi.mock("./session", () => ({
  chain: {
    getChainId: async () => 31337,
    getBalance: async () => 10n ** 18n,
    getBlock: async () => ({ number: 10n, hash: fixture.block }),
    waitForTransactionReceipt: async () => ({
      transactionHash: fixture.hash,
      status: "success",
    }),
    getTransaction: async () => ({
      from: fixture.player,
      to: fixture.sent.to,
      input: fixture.data,
      value: fixture.sent.value,
    }),
  },
}));

const open = vi.fn();
beforeEach(() => {
  open.mockReset();
  fixture.walletType = "injected";
  fixture.sent = { to: fixture.world, value: 0n };
  const storage = new Map<string, string>();
  vi.stubEnv("VITE_DEFAULT_RPC", "http://127.0.0.1:18666");
  vi.stubGlobal("window", { open });
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function pluginRequest() {
  const replies: Record<string, unknown> = {
    eth_chainId: "0x7a69",
    eth_getBlockByNumber: { hash: fixture.block },
    eth_accounts: [fixture.player],
    eth_sendTransaction: fixture.hash,
  };
  return vi.fn(async ({ method }: { method: string }) => replies[method]);
}

it("signs from the selected DF plugin without opening the TagAI page", async () => {
  const request = pluginRequest();
  const signer = openSpawnSigner(fixture.player, { request });
  await signer.sign(fixture.data);
  signer.close();
  expect(open).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledWith({
    method: "eth_sendTransaction",
    params: [
      {
        from: fixture.player,
        to: fixture.world,
        data: fixture.data,
        value: "0x0",
      },
    ],
  });
});

it("preserves the target and payable value of a game interaction", async () => {
  const to = "0x3333333333333333333333333333333333333333";
  fixture.sent = { to, value: 13n };
  const request = pluginRequest();
  const signer = openSpawnSigner(fixture.player, { request });
  await expect(signer.send(to, fixture.data, 13n)).resolves.toBe(fixture.hash);
  expect(request).toHaveBeenCalledWith({
    method: "eth_sendTransaction",
    params: [{ from: fixture.player, to, data: fixture.data, value: "0xd" }],
  });
  expect(open).not.toHaveBeenCalled();
});

it("opens a signing page only on the official TagAI origin for Privy", () => {
  fixture.walletType = "privy";
  vi.stubEnv(
    "VITE_TAGAI_SPAWN_SIGNER_URL",
    "http://localhost:5173/assets/df-spawn-sign.html",
  );
  expect(() => openSpawnSigner(fixture.player)).toThrow("尚未接通");
  expect(open).not.toHaveBeenCalled();
  const url = "https://tagai.fun/assets/df-spawn-sign.html";
  const close = vi.fn();
  open.mockReturnValue({ close });
  vi.stubEnv("VITE_TAGAI_SPAWN_SIGNER_URL", url);
  openSpawnSigner(fixture.player).close();
  expect(open).toHaveBeenCalledWith(
    url,
    "_blank",
    "popup,width=520,height=720",
  );
  expect(close).toHaveBeenCalledOnce();
});

it("rejects another chain at the same chain ID before asking the plugin to sign", async () => {
  const request = vi.fn(async ({ method }: { method: string }) =>
    method === "eth_chainId" ? "0x7a69" : { hash: fixture.hash },
  );
  const signer = openSpawnSigner(fixture.player, { request });
  await expect(signer.sign(fixture.data)).rejects.toThrow("不是当前 DF 测试链");
  expect(request).not.toHaveBeenCalledWith(
    expect.objectContaining({
      method: "eth_sendTransaction",
    }),
  );
  expect(open).not.toHaveBeenCalled();
});
