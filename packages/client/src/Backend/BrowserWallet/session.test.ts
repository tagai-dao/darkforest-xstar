import { describe, it, expect, vi, afterEach } from "vitest";
import { getAddress, padHex, zeroAddress } from "viem";
import {
  chain,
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
const playerTable =
  "0x74626466000000000000000000000000506c6179657200000000000000000000";

function playerRecord(burner: string) {
  return `${burner}${"00".repeat(12)}` as `0x${string}`;
}

describe("browser session authorization", () => {
  afterEach(() => vi.restoreAllMocks());
  it.each([
    [device, true],
    [player, false],
    [zeroAddress, false],
  ] as const)(
    "treats the proxy as authorized only when it is the player's burner (%s)",
    async (burner, expected) => {
      vi.spyOn(chain, "getChainId").mockResolvedValue(56);
      vi.spyOn(chain, "getBlock").mockResolvedValue({
        number: 987n,
        timestamp: 100n,
      } as Awaited<ReturnType<typeof chain.getBlock>>);
      vi.spyOn(chain, "getBalance").mockResolvedValue(1n);
      const read = vi
        .spyOn(chain, "readContract")
        .mockResolvedValue([playerRecord(burner), "0x", "0x"] as never);
      const state = await grantState({ player, world }, device);
      expect(state.authorized).toBe(expected);
      expect(state.burner).toBe(getAddress(burner));
      expect(state.expires).toBe(0);
      expect(read).toHaveBeenCalledWith(
        expect.objectContaining({
          address: world,
          functionName: "getRecord",
          args: [playerTable, [padHex(player)]],
        }),
      );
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
