import type { PublicClient } from "viem";
import { bsc } from "viem/chains";
import { describe, expect, it, vi } from "vitest";

import { readSilverPoolState } from "./silverPoolState";

const TOKEN = "0x935FB3D106c259840d4abE96351867fb63123333";
const BLOCK = 135775900n;

function quoteClient() {
  return {
    chain: bsc,
    getBlockNumber: vi.fn().mockResolvedValue(BLOCK),
    multicall: vi.fn(),
  };
}

describe("silver pool", () => {
  it("reads the actual pool and token on one pinned Multicall, including zero stake", async () => {
    const mock = quoteClient();
    const pool = "0x375dED0C49aEb8DdD3E9DB6A4b5c84A0adD93C9F";
    mock.multicall.mockResolvedValueOnce([0n, "Starship"]);
    expect(
      await readSilverPoolState(mock as unknown as PublicClient, pool, TOKEN),
    ).toEqual({ total: 0n, symbol: "Starship" });
    expect(mock.multicall).toHaveBeenCalledWith({
      blockNumber: BLOCK,
      multicallAddress: bsc.contracts.multicall3.address,
      allowFailure: false,
      contracts: [
        expect.objectContaining({
          address: pool,
          functionName: "getTotalStakedAmount",
        }),
        expect.objectContaining({ address: TOKEN, functionName: "symbol" }),
      ],
    });
  });
});
