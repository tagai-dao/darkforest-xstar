import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchHomeRounds } from "./homeRounds";

describe("home rounds", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads round numbers and worlds from the API list", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          chainId: 31337,
          currentRound: 2,
          rounds: [
            { round: 3, world: "0x" + "b".repeat(40), gamePath: "/bbbbbbbb" },
            {
              round: 4,
              world: "0x0bba61c9641f07a8c2b9291f0e88a942230d1b50",
              gamePath: "https://example.invalid",
            },
            {
              round: 2,
              world: "0x0bba61c9641f07a8c2b9291f0e88a942230d1b50",
              initialBlock: 139673386,
              gamePath: "/0bba61c9",
              current: true,
            },
            {
              round: 1,
              world: "0x925b0cdc27f710ec3a3ae627a3f0c656358c7765",
              initialBlock: 139662904,
              gamePath: "/925b0cdc",
              current: false,
            },
          ],
        }),
      })),
    );

    await expect(
      fetchHomeRounds(31337, "0x0bba61c9641f07a8c2b9291f0e88a942230d1b50"),
    ).resolves.toMatchObject({
      currentRound: 2,
      rounds: [{ round: 2 }, { round: 1 }],
    });
  });

  it("skips a potentially stale API list for a single new deployment", async () => {
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    expect(await fetchHomeRounds(9999, "0x" + "f".repeat(40))).toBeUndefined();
    expect(request).not.toHaveBeenCalled();
  });
});
