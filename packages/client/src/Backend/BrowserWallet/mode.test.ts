import { getAddress, type Hex } from "viem";
import { afterEach, expect, it, vi } from "vitest";

import runtime from "../../../../contracts/script/multicall3.bytecode?raw";
import {
  adoptReplacement,
  chain,
  createReplacement,
  forgetAgentPair,
  forgetBrowser,
  listKeys,
  loadAgentPair,
  loadKey,
  localAccount,
  rememberAgentPair,
  rememberBrowser,
  rememberedAccount,
  renewUnlock,
  replaceProxyBurner,
  restoreBrowser,
  unlockByAddress,
} from "./session";

const records = new Map<string, unknown>();
vi.mock("idb", () => ({
  openDB: async () => ({
    get: (_: string, id: string) => structuredClone(records.get(id)),
    getAllKeys: () => [...records.keys()],
    put: (_: string, value: unknown, id: string) =>
      records.set(id, structuredClone(value)),
    add: (_: string, value: unknown, id: string) =>
      records.set(id, structuredClone(value)),
    delete: (_: string, id: string) => records.delete(id),
    transaction: () => ({
      store: {
        get: (id: string) => structuredClone(records.get(id)),
        put: (value: unknown, id: string) =>
          records.set(id, structuredClone(value)),
        delete: (id: string) => records.delete(id),
      },
      done: Promise.resolve(),
    }),
    close: () => {},
  }),
}));
const world = getAddress("0x1111111111111111111111111111111111111111");
const player = getAddress("0x2222222222222222222222222222222222222222");
const other = getAddress("0x3333333333333333333333333333333333333333");
const scope = { player, world };
const expires = Math.floor(Date.now() / 1000) + 3600;

afterEach(() => {
  records.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
function grant(delegate: string, valid = true) {
  vi.spyOn(chain, "getChainId").mockResolvedValue(56);
  vi.spyOn(chain, "getBlock").mockResolvedValue({
    number: 12n,
    timestamp: BigInt(expires - 300),
  } as Awaited<ReturnType<typeof chain.getBlock>>);
  const burner = valid ? delegate : other;
  vi.spyOn(chain, "getCode").mockResolvedValue(runtime.trim() as Hex);
  vi.spyOn(chain, "multicall").mockResolvedValue([
    [`${burner}${"00".repeat(12)}`, "0x", "0x"],
    0n,
    0n,
  ] as never);
}
it("remembers a short password unlock per player and clears it in Agent mode", async () => {
  const account = await localAccount(scope, "7", true);
  await rememberBrowser({ ...scope, account, expires });
  expect(await restoreBrowser({ ...scope, player: other })).toBeUndefined();
  grant(account.address);
  expect((await restoreBrowser(scope))?.account.address).toBe(account.address);
  await forgetBrowser(scope);
  expect(await restoreBrowser(scope)).toBeUndefined();
  expect((await localAccount(scope, "7")).address).toBe(account.address);
});
it("reuses the same browser proxy after the World changes", async () => {
  const account = await localAccount(scope, "7", true);
  expect((await localAccount({ ...scope, world: other }, "7")).address).toBe(
    account.address,
  );
});
it("does not restore an unauthorized proxy but keeps the unlock for other rounds", async () => {
  const account = await localAccount(scope, "x", true);
  await rememberBrowser({ ...scope, account, expires });
  grant(account.address, false);
  expect(await restoreBrowser(scope)).toBeUndefined();
  grant(account.address);
  expect(
    (await restoreBrowser({ ...scope, world: other }))?.account.address,
  ).toBe(account.address);
});

it("remembers Agent credentials for the same World and player until the matching token is removed", async () => {
  const credential = {
    token: "paired-agent",
    reader: "paired-browser",
    delegate: other,
    grantExpires: expires,
    expiresAt: expires * 1000,
  };
  await rememberAgentPair(scope, credential);
  expect(await loadAgentPair(scope)).toEqual(credential);
  expect(await loadAgentPair({ ...scope, player: other })).toBeUndefined();
  expect(await loadAgentPair({ ...scope, world: other })).toBeUndefined();
  await forgetAgentPair(scope, "old-token");
  expect(await loadAgentPair(scope)).toEqual(credential);
  await forgetAgentPair(scope, credential.token);
  expect(await loadAgentPair(scope)).toBeUndefined();
});

const DAY = 24 * 60 * 60 * 1000;

it("renews the unlock whenever the game is opened and drops it after 3 idle days", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const account = await localAccount(scope, "7", true);
  await rememberBrowser({ ...scope, account, expires });
  // 每隔 2 天打开一次，一直不用输入密码。
  for (let i = 0; i < 3; i++) {
    vi.setSystemTime(Date.now() + 2 * DAY);
    expect((await rememberedAccount(scope))?.address).toBe(account.address);
  }
  vi.setSystemTime(Date.now() + 3 * DAY);
  expect(await rememberedAccount(scope)).toBeUndefined();
  // 过期后记录已删除，把时间调回去也不能恢复。
  vi.setSystemTime(Date.now() - 3 * DAY);
  expect(await rememberedAccount(scope)).toBeUndefined();
  expect((await localAccount(scope, "7")).address).toBe(account.address);
});

it("does not revive an unlock that was already forgotten", async () => {
  const account = await localAccount(scope, "7", true);
  await rememberBrowser({ ...scope, account, expires });
  await forgetBrowser(scope);
  expect(await renewUnlock(player, account.address)).toBeUndefined();
  expect(await rememberedAccount(scope)).toBeUndefined();
});

/** 模拟链上每个 World 各自绑定的 burner。 */
function mockBurners(burners: Record<string, string>) {
  vi.spyOn(chain, "getChainId").mockResolvedValue(56);
  vi.spyOn(chain, "getBlock").mockResolvedValue({
    number: 12n,
    timestamp: 1n,
  } as Awaited<ReturnType<typeof chain.getBlock>>);
  vi.spyOn(chain, "getBalance").mockResolvedValue(10n ** 18n);
  vi.spyOn(chain, "readContract").mockImplementation((async ({
    address,
  }: {
    address: string;
  }) => [
    burners[address] ? `${burners[address]}${"00".repeat(12)}` : "0x",
    "0x",
    "0x",
  ]) as never);
}

it("uses the new proxy after replacement while earlier rounds keep the old one", async () => {
  const newRound = getAddress("0x4444444444444444444444444444444444444444");
  const oldRound = { ...scope, world: other };
  const old = await localAccount(scope, "old", true);
  const burners: Record<string, string> = {
    [world]: old.address,
    [other]: old.address,
  };
  mockBurners(burners);

  // 忘记旧密码也能建新代理；上链前仍使用旧代理。
  const next = await createReplacement(player, "new");
  expect(next.address).not.toBe(old.address);
  expect((await loadKey(scope))?.delegate).toBe(old.address);

  // 换绑已上链但页面没来得及收尾，下次读取时自动补上。
  burners[world] = next.address;
  expect((await loadKey(scope))?.delegate).toBe(next.address);
  expect((await localAccount(scope, "new")).address).toBe(next.address);
  expect((await localAccount(oldRound, "old")).address).toBe(old.address);
  expect((await loadKey({ ...scope, world: newRound }))?.delegate).toBe(
    next.address,
  );
});

it("resumes an unfinished replacement and never loses a funded key", async () => {
  const old = await localAccount(scope, "old", true);
  const first = await createReplacement(player, "a");
  expect((await createReplacement(player, "a")).address).toBe(first.address);
  const second = await createReplacement(player, "b");
  expect(second.address).not.toBe(first.address);

  // 不是正在更换的地址，不会改变当前代理。
  await adoptReplacement(player, first.address);
  expect((await listKeys(player))[0].delegate).toBe(old.address);

  await adoptReplacement(player, second.address);
  const keys = await listKeys(player);
  expect(keys[0].delegate).toBe(second.address);
  expect(keys).toHaveLength(3);
  for (const [account, password] of [
    [old, "old"],
    [first, "a"],
    [second, "b"],
  ] as const)
    expect(
      (await unlockByAddress(player, account.address, password)).address,
    ).toBe(account.address);
});

it("refuses to replace in an ended round before sending any gas", async () => {
  const old = await localAccount(scope, "old", true);
  mockBurners({ [world]: old.address });
  vi.spyOn(chain, "getCode").mockResolvedValue(runtime.trim() as Hex);
  vi.spyOn(chain, "multicall").mockResolvedValue([
    true,
    ["0x"],
    ["0x"],
    ["0x"],
    ["0x"],
    0n,
    0n,
  ] as never);
  const send = vi.fn();
  await expect(replaceProxyBurner(scope, "new", { send })).rejects.toThrow(
    "本局已结束",
  );
  expect(send).not.toHaveBeenCalled();
  expect((await loadKey(scope))?.delegate).toBe(old.address);
});
