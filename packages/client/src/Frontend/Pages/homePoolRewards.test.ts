import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchPoolRewards } from "./homePoolRewards";

const scope = {
  chainId: 56,
  world: "0x0000000000000000000000000000000000000001",
  pool: "0x0000000000000000000000000000000000000002",
  token: "0x0000000000000000000000000000000000000003",
} as const;

describe("indexed pool rewards", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("preserves the exact amount and coverage from the game API", async () => {
    const request = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ...scope,
        amount: "700000000000000001",
        communityClaimedAmount: "23",
        communityClaimsThroughBlock: 140000041,
        startBlock: "140000001",
        throughBlock: "140000050",
      }),
    });
    vi.stubGlobal("fetch", request);
    await expect(fetchPoolRewards(scope)).resolves.toEqual({
      amount: 700000000000000001n,
      communityClaimedAmount: 23n,
      startBlock: 140000001n,
      throughBlock: 140000050n,
    });
    expect(request).toHaveBeenCalledWith(
      expect.stringContaining(`/api/rewards/56/${scope.world}/${scope.pool}`),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("leaves the amount unavailable for an unindexed scope or incompatible token", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ...scope,
          token: scope.pool,
          amount: "1",
          startBlock: "2",
          throughBlock: "3",
        }),
      });
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchPoolRewards(scope)).resolves.toBeUndefined();
    await expect(fetchPoolRewards(scope)).resolves.toBeUndefined();
  });
});
