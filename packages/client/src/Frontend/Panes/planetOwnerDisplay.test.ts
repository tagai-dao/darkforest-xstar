import { EMPTY_ADDRESS } from "@df/constants";
import { describe, expect, it } from "vitest";

import { shouldShowSidePaneOwner } from "./planetOwnerDisplay";

const ACCOUNT = "0x1111111111111111111111111111111111111111";
const OTHER = "0x76b713f30734450ce0000000000000000000450c";

describe("shouldShowSidePaneOwner", () => {
  it("shows another player's occupied planet", () => {
    expect(shouldShowSidePaneOwner(OTHER, ACCOUNT)).toBe(true);
  });

  it("hides the current player's own planet", () => {
    expect(shouldShowSidePaneOwner(ACCOUNT, ACCOUNT)).toBe(false);
    expect(shouldShowSidePaneOwner(ACCOUNT.toUpperCase(), ACCOUNT)).toBe(false);
  });

  it("hides unoccupied planets", () => {
    expect(shouldShowSidePaneOwner(EMPTY_ADDRESS, ACCOUNT)).toBe(false);
    expect(shouldShowSidePaneOwner(undefined, ACCOUNT)).toBe(false);
  });
});
