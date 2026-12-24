import { describe, it, expect, vi, afterEach } from "vitest";
import { bsc } from "viem/chains";
import { getAddress, padHex, zeroHash } from "viem";
import {
  chain,
  controlId,
  grantState,
  isProxyPaused,
  session,
  setProxyPaused,
  subscribe,
  switchSession,
  unlockedSession,
  type Session,
} from "./session";
import { privateKeyToAccount } from "viem/accounts";

const world = getAddress("0x1111111111111111111111111111111111111111");
const player = getAddress("0x2222222222222222222222222222222222222222");
const device = getAddress("0x3333333333333333333333333333333333333333");
const controller = getAddress("0x4444444444444444444444444444444444444444");
describe("browser session authorization", () => {
  afterEach(() => vi.restoreAllMocks());
  it.each([
    [controlId, 101n, true],
    [controlId, 100n, false],
    [zeroHash, 101n, false],
  ] as const)(
    "checks the World delegation and device grant at the same block (%s, %s)",
    async (delegation, expiry, expected) => {
      vi.spyOn(chain, "getChainId").mockResolvedValue(56);
      vi.spyOn(chain, "getBlock").mockResolvedValue({
        number: 987n,
        timestamp: 100n,
      } as Awaited<ReturnType<typeof chain.getBlock>>);
      vi.spyOn(chain, "getBalance").mockResolvedValue(1n);
      const batch = vi
        .spyOn(chain, "multicall")
        .mockResolvedValueOnce([[`${controller}01`], [delegation]])
        .mockResolvedValueOnce([world, [device, expiry]]);
      const state = await grantState({ player, world }, device);
      expect(state.authorized).toBe(expected);
      expect(batch).toHaveBeenCalledTimes(2);
      for (const [params] of batch.mock.calls)
        expect(params).toMatchObject({
          blockNumber: 987n,
          allowFailure: false,
          multicallAddress: bsc.contracts.multicall3.address,
        });
      expect(batch.mock.calls[0][0].contracts).toMatchObject([
        {
          address: world,
          functionName: "getRecord",
          args: [
            "0x7462776f726c6400000000000000000053797374656d73000000000000000000",
            [controlId],
          ],
        },
        {
          address: world,
          functionName: "getRecord",
          args: [
            "0x7462776f726c640000000000000000005573657244656c65676174696f6e436f",
            [padHex(player), padHex(device)],
          ],
        },
      ]);
      expect(batch.mock.calls[1][0].contracts).toMatchObject([
        { address: controller, functionName: "world" },
        { address: controller, functionName: "grants", args: [player] },
      ]);
    },
  );
});

it("pauses signing for the current page without clearing the unlocked proxy session", () => {
  const active: Session = {
    player,
    world,
    account: privateKeyToAccount(`0x${"11".repeat(32)}`),
    expires: 101,
  };
  const stateChanged = vi.fn();
  const unsubscribe = subscribe(stateChanged);
  try {
    switchSession(active);
    setProxyPaused(true);
    expect(session()).toBeUndefined();
    expect(unlockedSession()).toBe(active);
    expect(isProxyPaused()).toBe(true);

    setProxyPaused(false);
    expect(session()).toBe(active);
    expect(isProxyPaused()).toBe(false);
    expect(stateChanged).toHaveBeenCalledTimes(3);

    setProxyPaused(true);
    switchSession();
    expect(unlockedSession()).toBeUndefined();
    expect(isProxyPaused()).toBe(false);
  } finally {
    unsubscribe();
    switchSession();
  }
});
