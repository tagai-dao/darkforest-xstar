import { describe, expect, it } from "vitest";

import {
  listRounds,
  matchRound,
  pathRoundSlug,
  resolveRound,
} from "./knownRounds";

const live = {
  address: "0x0BBA61C9641F07a8c2B9291f0e88A942230d1B50",
  blockNumber: 139673386,
};
const previous = "0x925B0CDc27f710ec3a3Ae627a3F0c656358C7765";

describe("known rounds", () => {
  it("keeps the live round first and still lists the previous local round", () => {
    const rounds = listRounds(31337, live);
    expect(rounds[0]?.address.toLowerCase()).toBe(live.address.toLowerCase());
    expect(
      rounds.some(
        (round) => round.address.toLowerCase() === previous.toLowerCase(),
      ),
    ).toBe(true);
  });

  it("reads the round slug from the homepage path", () => {
    expect(pathRoundSlug("/")).toBeUndefined();
    expect(pathRoundSlug("/0bba61c9")).toBe("0bba61c9");
    expect(pathRoundSlug("/925b0cdc")).toBe("925b0cdc");
    expect(pathRoundSlug("/market")).toBeUndefined();
  });

  it("opens a previous round from its short URL", () => {
    expect(
      resolveRound({
        chainId: 31337,
        pathname: "/925b0cdc",
        live,
      }).address.toLowerCase(),
    ).toBe(previous.toLowerCase());
    expect(
      resolveRound({ chainId: 31337, pathname: "/", live }).address,
    ).toBe(live.address);
    expect(matchRound("925b0cdc", listRounds(31337, live))?.blockNumber).toBe(
      139662904,
    );
  });
});
