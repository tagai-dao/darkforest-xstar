import { encodeFunctionData, parseAbi, type Hex } from "viem";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { openSpawnSigner } from "./spawnSigner";

const fixture = vi.hoisted(() => ({
  player: "0x1111111111111111111111111111111111111111" as const,
  world: "0x2222222222222222222222222222222222222222" as const,
  hash: "0x" + "a".repeat(64),
  block: "0x" + "b".repeat(64),
  data: "0x12345678" as const,
  transactionInput: undefined as Hex | undefined,
  walletType: "injected" as "injected" | "privy",
  balance: 10n ** 18n,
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
    getBalance: async () => fixture.balance,
    getBlock: async () => ({ number: 10n, hash: fixture.block }),
    waitForTransactionReceipt: async () => ({
      transactionHash: fixture.hash,
      status: "success",
    }),
    getTransaction: async () => ({
      from: fixture.player,
      to: fixture.sent.to,
      input: fixture.transactionInput ?? fixture.data,
      value: fixture.sent.value,
    }),
  },
}));

const open = vi.fn();
beforeEach(() => {
  open.mockReset();
  fixture.walletType = "injected";
  fixture.balance = 10n ** 18n;
  fixture.transactionInput = undefined;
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
  const signer = await openSpawnSigner(fixture.player, { request });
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
  const signer = await openSpawnSigner(fixture.player, { request });
  await expect(signer.send(to, fixture.data, 13n)).resolves.toBe(fixture.hash);
  expect(request).toHaveBeenCalledWith({
    method: "eth_sendTransaction",
    params: [{ from: fixture.player, to, data: fixture.data, value: "0xd" }],
  });
  expect(open).not.toHaveBeenCalled();
});

it.each(["injected", "privy"] as const)(
  "reports zero gas before opening the %s signer",
  async (walletType) => {
    fixture.walletType = walletType;
    fixture.balance = 0n;
    vi.stubEnv("VITE_TAGAI_SPAWN_SIGNER_URL", undefined);
    const request = pluginRequest();
    await expect(openSpawnSigner(fixture.player, { request })).rejects.toThrow(
      "Gas 余额为 0",
    );
    expect(open).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
  },
);

it("opens a signing page only on the official TagAI origin for Privy", async () => {
  fixture.walletType = "privy";
  vi.stubEnv("VITE_TAGAI_SPAWN_SIGNER_URL", undefined);
  await expect(openSpawnSigner(fixture.player)).rejects.toThrow("尚未接通");
  expect(open).not.toHaveBeenCalled();
  vi.stubEnv(
    "VITE_TAGAI_SPAWN_SIGNER_URL",
    "http://localhost:5173/assets/df-spawn-sign.html",
  );
  await expect(openSpawnSigner(fixture.player)).rejects.toThrow("尚未接通");
  expect(open).not.toHaveBeenCalled();
  const url = "https://tagai.fun/assets/df-spawn-sign.html";
  const close = vi.fn();
  open.mockReturnValue({ close });
  vi.stubEnv("VITE_TAGAI_SPAWN_SIGNER_URL", url);
  (await openSpawnSigner(fixture.player)).close();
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
  const signer = await openSpawnSigner(fixture.player, { request });
  await expect(signer.sign(fixture.data)).rejects.toThrow("不是当前 DF 测试链");
  expect(request).not.toHaveBeenCalledWith(
    expect.objectContaining({
      method: "eth_sendTransaction",
    }),
  );
  expect(open).not.toHaveBeenCalled();
});

it("settles a pending Privy signature when the trusted popup reports cancellation", async () => {
  fixture.walletType = "privy";
  vi.stubEnv(
    "VITE_TAGAI_SPAWN_SIGNER_URL",
    "https://tagai.fun/assets/df-spawn-sign.html",
  );
  const popup = { closed: false, close: vi.fn(), postMessage: vi.fn() };
  const addEventListener = vi.fn();
  const removeEventListener = vi.fn();
  open.mockReturnValue(popup);
  vi.stubGlobal("window", { open, addEventListener, removeEventListener });

  const signer = await openSpawnSigner(fixture.player);
  const signing = signer.sign(fixture.data);
  const rejected = expect(signing).rejects.toThrow("已取消 TagAI 签名");
  try {
    await vi.waitFor(() => expect(popup.postMessage).toHaveBeenCalled());
    expect(popup.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ chainId: 31337, world: fixture.world }),
      "https://tagai.fun",
    );
    const [{ protocol, id }] = popup.postMessage.mock.calls[0];
    const [, receive] = addEventListener.mock.calls[0];
    receive({
      origin: "https://tagai.fun",
      source: popup,
      data: { protocol, id, type: "error", error: "已取消 TagAI 签名。" },
    });
    await rejected;
    expect(removeEventListener).toHaveBeenCalledExactlyOnceWith(
      "message",
      receive,
    );
  } finally {
    signer.close();
  }
});

const token = "0x3333333333333333333333333333333333333333";
const silverSystem = "0x4444444444444444444444444444444444444444";
const approvalAbi = parseAbi([
  "function approve(address,uint256) returns(bool)",
  "function transfer(address,uint256) returns(bool)",
]);
const approval = (spender: `0x${string}`, amount: bigint) =>
  encodeFunctionData({
    abi: approvalAbi,
    functionName: "approve",
    args: [spender, amount],
  });

it("accepts a higher amount when the wallet edits an AIPRO approval", async () => {
  fixture.sent = { to: token, value: 0n };
  fixture.transactionInput = approval(silverSystem, 1406300n);
  const request = pluginRequest();
  const signer = await openSpawnSigner(fixture.player, { request });
  await expect(
    signer.approveToken(token, silverSystem, 800n, 750n),
  ).resolves.toBe(fixture.hash);
  expect(request).toHaveBeenCalledWith({
    method: "eth_sendTransaction",
    params: [
      {
        from: fixture.player,
        to: token,
        data: approval(silverSystem, 800n),
        value: "0x0",
      },
    ],
  });
});

it("reports an edited approval below the amount needed for the purchase", async () => {
  fixture.sent = { to: token, value: 0n };
  fixture.transactionInput = approval(silverSystem, 749n);
  const signer = await openSpawnSigner(fixture.player, { request: pluginRequest() });
  await expect(
    signer.approveToken(token, silverSystem, 800n, 750n),
  ).rejects.toThrow("授权额度低于");
});

it.each([
  {
    name: "spender",
    input: approval(fixture.world, 1406300n),
    to: token,
    value: 0n,
  },
  {
    name: "token",
    input: approval(silverSystem, 1406300n),
    to: fixture.world,
    value: 0n,
  },
  {
    name: "value",
    input: approval(silverSystem, 1406300n),
    to: token,
    value: 1n,
  },
  {
    name: "function",
    input: encodeFunctionData({
      abi: approvalAbi,
      functionName: "transfer",
      args: [silverSystem, 1406300n],
    }),
    to: token,
    value: 0n,
  },
])(
  "still rejects changes to the approval $name",
  async ({ input, to, value }) => {
    fixture.sent = { to, value };
    fixture.transactionInput = input;
    const signer = await openSpawnSigner(fixture.player, {
      request: pluginRequest(),
    });
    await expect(
      signer.approveToken(token, silverSystem, 800n, 750n),
    ).rejects.toThrow("与本局请求不匹配");
  },
);

it("still requires exact calldata for a normal game signer request", async () => {
  fixture.sent = { to: token, value: 0n };
  fixture.transactionInput = approval(silverSystem, 1406300n);
  const signer = await openSpawnSigner(fixture.player, { request: pluginRequest() });
  await expect(
    signer.send(token, approval(silverSystem, 800n)),
  ).rejects.toThrow("与本局请求不匹配");
});

it("reports an unresponsive wallet before requesting a signature", async () => {
  vi.useFakeTimers();
  try {
    const request = vi.fn(() => new Promise(() => {}));
    const signer = await openSpawnSigner(fixture.player, { request });
    const rejected = expect(signer.sign(fixture.data)).rejects.toThrow(
      "插件钱包没有响应",
    );
    await vi.advanceTimersByTimeAsync(8000);
    await rejected;
    expect(request).toHaveBeenCalledExactlyOnceWith({ method: "eth_chainId" });
  } finally {
    vi.useRealTimers();
  }
});
