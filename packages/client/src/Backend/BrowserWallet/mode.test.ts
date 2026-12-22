import { it, expect, vi, afterEach } from "vitest";
import { getAddress, zeroHash } from "viem";
import {
  chain,
  localAccount,
  rememberBrowser,
  forgetAgentPair,
  forgetBrowser,
  loadAgentPair,
  rememberAgentPair,
  restoreBrowser,
  controlId,
} from "./session";

const records = new Map<string, unknown>();
vi.mock("idb", () => ({
  openDB: async () => ({
    get: (_: string, id: string) => structuredClone(records.get(id)),
    put: (_: string, value: unknown, id: string) =>
      records.set(id, structuredClone(value)),
    add: (_: string, value: unknown, id: string) =>
      records.set(id, structuredClone(value)),
    delete: (_: string, id: string) => records.delete(id),
    transaction: () => ({
      store: {
        get: (id: string) => structuredClone(records.get(id)),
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
  vi.restoreAllMocks();
});
function grant(delegate: string, valid = true) {
  vi.spyOn(chain, "getChainId").mockResolvedValue(56);
  vi.spyOn(chain, "getBlock").mockResolvedValue({
    number: 12n,
    timestamp: BigInt(expires - 300),
  } as Awaited<ReturnType<typeof chain.getBlock>>);
  vi.spyOn(chain, "getBalance").mockResolvedValue(0n);
  vi.spyOn(chain, "multicall")
    .mockResolvedValueOnce([[`${other}01`], [valid ? controlId : zeroHash]])
    .mockResolvedValueOnce([world, [delegate, BigInt(expires)]]);
}
it("remembers a short password unlock only for its world and player and clears it in Agent mode", async () => {
  const account = await localAccount(scope, "7", true);
  await rememberBrowser({ ...scope, account, expires });
  expect(await restoreBrowser({ ...scope, player: other })).toBeUndefined();
  expect(await restoreBrowser({ ...scope, world: other })).toBeUndefined();
  grant(account.address);
  expect((await restoreBrowser(scope))?.account.address).toBe(account.address);
  await forgetBrowser(scope);
  expect(await restoreBrowser(scope)).toBeUndefined();
  expect((await localAccount(scope, "7")).address).toBe(account.address);
});
it("discards expired and revoked unlocks", async () => {
  const account = await localAccount(scope, "x", true);
  await rememberBrowser({ ...scope, account, expires: 1 });
  expect(await restoreBrowser(scope)).toBeUndefined();
  await rememberBrowser({ ...scope, account, expires });
  grant(account.address, false);
  expect(await restoreBrowser(scope)).toBeUndefined();
  expect(await restoreBrowser(scope)).toBeUndefined();
  expect(chain.multicall).toHaveBeenCalledTimes(2);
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
