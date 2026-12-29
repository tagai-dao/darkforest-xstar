import { parseEther, zeroHash } from "viem";
import { beforeEach, expect, it, vi } from "vitest";

import { beginAction, pendingAction } from "./pending";
import { drainProxyGas, gasTransferValue, withdrawProxyGas } from "./proxyGas";

const setup = vi.hoisted(() => ({
  player: "0x1111111111111111111111111111111111111111" as const,
  world: "0x2222222222222222222222222222222222222222" as const,
  account: { address: "0x3333333333333333333333333333333333333333" as const },
  identity: vi.fn(),
  session: vi.fn(),
  isProxyPaused: vi.fn(),
  localAccount: vi.fn(),
  getChainId: vi.fn(),
  getGasPrice: vi.fn(),
  getBalance: vi.fn(),
  estimateGas: vi.fn(),
  send: vi.fn(),
  receipt: vi.fn(),
}));

vi.mock("./tagai", () => ({
  identity: setup.identity,
  roundWorld: setup.world,
}));
vi.mock("./session", () => ({
  chain: {
    chain: { id: 31337 },
    getChainId: setup.getChainId,
    getGasPrice: setup.getGasPrice,
    getBalance: setup.getBalance,
    estimateGas: setup.estimateGas,
    waitForTransactionReceipt: setup.receipt,
  },
  wallet: { sendTransaction: setup.send },
  localAccount: setup.localAccount,
  unlockByAddress: setup.localAccount,
  session: setup.session,
  isProxyPaused: setup.isProxyPaused,
  matches: (
    first: { player: string; world: string },
    second: { player: string; world: string },
  ) => first.player === second.player && first.world === second.world,
}));

const scope = { player: setup.player, world: setup.world };
const value = parseEther("0.001");

beforeEach(() => {
  vi.resetAllMocks();
  setup.identity.mockReturnValue({ address: setup.player });
  setup.session.mockReturnValue({ ...scope, account: setup.account });
  setup.localAccount.mockResolvedValue(setup.account);
  setup.getChainId.mockResolvedValue(31337);
  setup.getGasPrice.mockResolvedValue(2n);
  setup.getBalance.mockResolvedValue(value + 50000n);
  setup.estimateGas.mockResolvedValue(21000n);
  setup.send.mockResolvedValue(zeroHash);
  setup.receipt.mockResolvedValue({ status: "success" });
});

it("sends only the requested amount from the unlocked proxy to its TagAI wallet", async () => {
  await withdrawProxyGas(setup.player, setup.account.address, value, "");
  expect(setup.localAccount).not.toHaveBeenCalled();
  expect(setup.getBalance).toHaveBeenCalledWith({
    address: setup.account.address,
    blockTag: "pending",
  });
  expect(setup.estimateGas).toHaveBeenCalledWith({
    account: setup.account.address,
    to: setup.player,
    value,
    gasPrice: 2n,
    blockTag: "pending",
  });
  expect(setup.send).toHaveBeenCalledExactlyOnceWith({
    account: setup.account,
    to: setup.player,
    value,
    gas: 21000n,
    gasPrice: 2n,
    type: "legacy",
  });
  expect(setup.receipt).toHaveBeenCalledWith({ hash: zeroHash });
  expect(pendingAction()).toBeUndefined();
});

it("uses the saved proxy key with the local password if there is no unlocked session", async () => {
  setup.session.mockReturnValue(undefined);
  await withdrawProxyGas(
    setup.player,
    setup.account.address,
    value,
    "local password",
  );
  expect(setup.localAccount).toHaveBeenCalledWith(scope, "local password");
  expect(setup.send).toHaveBeenCalledOnce();
});

it("accounts for the estimated fee and blocks insufficient balance before sending", async () => {
  setup.estimateGas.mockResolvedValue(28000n);
  await expect(
    withdrawProxyGas(setup.player, setup.account.address, value, ""),
  ).rejects.toThrow("余额不足");
  expect(setup.send).not.toHaveBeenCalled();
  expect(pendingAction()).toBeUndefined();
});

it("rejects a switched TagAI identity and a mismatched proxy address", async () => {
  setup.identity
    .mockReturnValueOnce({ address: setup.player })
    .mockReturnValueOnce({ address: setup.world });
  await expect(
    withdrawProxyGas(setup.player, setup.account.address, value, ""),
  ).rejects.toThrow("主钱包已变化");
  await expect(
    withdrawProxyGas(setup.player, setup.world, value, ""),
  ).rejects.toThrow("代理钱包地址已变化");
  expect(setup.send).not.toHaveBeenCalled();
});

it("waits for the existing operation and reports a reverted withdrawal", async () => {
  const release = beginAction("move")!;
  try {
    await expect(
      withdrawProxyGas(setup.player, setup.account.address, value, ""),
    ).rejects.toThrow("上一笔");
    expect(setup.send).not.toHaveBeenCalled();
  } finally {
    release();
  }
  setup.receipt.mockResolvedValue({ status: "reverted" });
  await expect(
    withdrawProxyGas(setup.player, setup.account.address, value, ""),
  ).rejects.toThrow("提现未成功");
  expect(pendingAction()).toBeUndefined();
});

it("accepts exact decimal amounts and rejects zero or more than 18 decimals", () => {
  expect(gasTransferValue(" .001 ")).toBe(value);
  expect(() => gasTransferValue("0")).toThrow("大于 0");
  expect(() => gasTransferValue("0.0000000000000000001")).toThrow("18 位");
});

it("does not spend proxy gas while proxy signing is paused", async () => {
  setup.isProxyPaused.mockReturnValue(true);
  await expect(
    withdrawProxyGas(
      setup.player,
      setup.account.address,
      value,
      "local password",
    ),
  ).rejects.toThrow("请先恢复使用代理");
  expect(setup.localAccount).not.toHaveBeenCalled();
  expect(setup.send).not.toHaveBeenCalled();
  expect(pendingAction()).toBeUndefined();
});

it("returns the balance less gas only to the same main wallet, including after settlement", async () => {
  await drainProxyGas(setup.player, setup.account.address, "pass");
  expect(setup.send).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      account: setup.account,
      to: setup.player,
      value: value + 8000n,
      gas: 21000n,
      gasPrice: 2n,
    }),
  );
  expect(setup.receipt).toHaveBeenCalledWith({ hash: zeroHash });
});
it("aborts settlement withdrawals on an account change during local unlock", async () => {
  setup.identity
    .mockReturnValueOnce({ address: setup.player })
    .mockReturnValue({ address: setup.world });
  await expect(
    drainProxyGas(setup.player, setup.account.address, "pass"),
  ).rejects.toThrow("主钱包已变化");
  expect(setup.send).not.toHaveBeenCalled();
  expect(pendingAction()).toBeUndefined();
});
