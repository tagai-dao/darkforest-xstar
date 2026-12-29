import { getAddress, padHex, zeroAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bsc } from "viem/chains";
import { afterEach, describe, expect, it, vi } from "vitest";

import runtime from "../../../../contracts/script/multicall3.bytecode?raw";
import {
  chain,
  grantState,
  isProxyPaused,
  type Session,
  session,
  setProxyPaused,
  subscribe,
  switchSession,
  unlockedSession,
} from "./session";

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
      const multicallAddress = bsc.contracts.multicall3.address;
      const code = vi
        .spyOn(chain, "getCode")
        .mockResolvedValue(runtime.trim() as `0x${string}`);
      const read = vi
        .spyOn(chain, "multicall")
        .mockResolvedValue([
          [playerRecord(burner), "0x", "0x"],
          1n,
          2n,
        ] as never);
      const state = await grantState({ player, world }, device);
      expect(state.authorized).toBe(expected);
      expect(state.burner).toBe(getAddress(burner));
      expect(state.expires).toBe(0);
      expect(state.balance).toBe(1n);
      expect(code).toHaveBeenCalledWith({
        address: multicallAddress,
        blockNumber: 987n,
      });
      expect(read).toHaveBeenCalledExactlyOnceWith({
        multicallAddress,
        blockNumber: 987n,
        allowFailure: false,
        batchSize: 0,
        contracts: [
          expect.objectContaining({
            address: world,
            functionName: "getRecord",
            args: [playerTable, [padHex(player)]],
          }),
          expect.objectContaining({
            address: multicallAddress,
            functionName: "getEthBalance",
            args: [device],
          }),
          expect.objectContaining({
            address: multicallAddress,
            functionName: "getEthBalance",
            args: [player],
          }),
        ],
      });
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
