import type { LocationId } from "@df/types";
import { describe, expect, it } from "vitest";

import playerSkill from "../../../../../skills/darkforest-punk-player/SKILL.md?raw";

import {
  formatBuySilverOrder,
  formatClaimCommunityOrder,
  formatClaimRewardsOrder,
} from "../../Backend/GameLogic/moveOrder";
const FIXTURE_ACCOUNT = "0x0000000000000000000000000000000000000105";

const FIXTURE_CHAIN_ID = 31_337;
const FIXTURE_WORLD = "0x0000000000000000000000000000000000000100";
const FIXTURE_POOL = "0x0000000000000000000000000000000000000101";
const FIXTURE_COMMUNITY = "0x0000000000000000000000000000000000000102";
const FIXTURE_TOKEN = "0x0000000000000000000000000000000000000103";
const FIXTURE_SPENDER = "0x0000000000000000000000000000000000000104";
const PLANET = "a".padStart(64, "0") as LocationId;

function decodeOrder(order: string): Record<string, unknown> {
  return JSON.parse(order.slice(order.indexOf("\n") + 1)) as Record<
    string,
    unknown
  >;
}

describe("Nutbox order serialization", () => {
  it("binds a normal silver purchase to the chain and World selected when quoted", () => {
    const input = {
      chainId: FIXTURE_CHAIN_ID,
      worldAddress: FIXTURE_WORLD,
      planetId: PLANET,
      tier: 0,
      deadline: 1900000000,
      priceWhole: 2,
      priceWei: 2n * 10n ** 18n,
      silverDisplay: 20,
      paymentToken: FIXTURE_TOKEN,
      buySilverSystem: FIXTURE_SPENDER,
      entryFeeWei: 1n,
    };

    expect(decodeOrder(formatBuySilverOrder(input))).toMatchObject({
      chainId: FIXTURE_CHAIN_ID,
      worldAddress: FIXTURE_WORLD,
      paymentToken: FIXTURE_TOKEN,
      buySilverSystem: FIXTURE_SPENDER,
      priceWei: input.priceWei.toString(),
      deadline: input.deadline,
    });
  });

  it.each([
    ["game reward claim", formatClaimRewardsOrder],
    ["community reward claim", formatClaimCommunityOrder],
  ] as const)("preserves the verified native fee on a %s", (_name, format) => {
    const input = {
      chainId: FIXTURE_CHAIN_ID,
      worldAddress: FIXTURE_WORLD,
      account: FIXTURE_ACCOUNT,
      pool: FIXTURE_POOL,
      community: FIXTURE_COMMUNITY,
      pendingWei: 100n,
      valueWei: 3n,
    };

    expect(decodeOrder(format(input))).toMatchObject({
      chainId: FIXTURE_CHAIN_ID,
      worldAddress: FIXTURE_WORLD,
      account: FIXTURE_ACCOUNT,
      valueWei: input.valueWei.toString(),
    });
  });
});

function skillSection(title: string): string {
  const heading = `## ${title}\n`;
  const start = playerSkill.indexOf(heading);
  expect(start, `Missing skill section: ${title}`).toBeGreaterThanOrEqual(0);

  const bodyStart = start + heading.length;
  const nextHeading = playerSkill.indexOf("\n## ", bodyStart);
  return playerSkill.slice(
    bodyStart,
    nextHeading === -1 ? undefined : nextHeading,
  );
}

// These checks cover the published instructions. The signer is not implemented in the client,
// so these assertions do not execute a wallet or simulate an approval.
describe("Nutbox Agent instructions (static policy)", () => {
  it("requires trusted token, registered spender, and live quote checks before approval", () => {
    const section = skillSection("Pasted silver purchase");
    const approval = section.search(/\bapprove\s+`?paymentToken\b/i);
    const preflight = approval === -1 ? section : section.slice(0, approval);

    expect
      .soft(preflight, "Resolve the configured payment token from the World")
      .toMatch(/DFXStarConfig/);
    expect
      .soft(preflight, "Resolve the spender from the live system registry")
      .toMatch(
        /(?:SystemRegistry|registered\s+(?:BuySilverSystem|spender)|\bSystems\b)/i,
      );
    expect
      .soft(preflight, "Compare the selected tier and amount with a live quote")
      .toMatch(/\b(?:quote|on.chain price|recompute)\b/i);
    expect(
      preflight,
      "Stop before approval on a deployment or quote mismatch",
    ).toMatch(/\b(?:stop|reject|abort|refuse)\b/i);
  });

  it.each(["game", "community"])(
    "checks live fees and trusted destinations before signing a %s reward claim",
    (kind) => {
      const section = skillSection(`Pasted ${kind} reward claim`);

      expect
        .soft(section, "Read the current Committee operation fee")
        .toMatch(/(?:getPoolOperationFee|current (?:pool )?operation fee)/i);
      expect
        .soft(section, "Resolve the claim destination from trusted state")
        .toMatch(
          /(?:DFXStarConfig|getCommunity|trusted (?:World|pool|Community))/,
        );
      expect(
        section,
        "Do not assume every deployment accepts zero value",
      ).not.toMatch(/(?:valueWei`?,?\s+which is 0|\bvalue 0\b)/i);
    },
  );
});

// The former PublicGameStatus effect now lives in gameAccountSnapshot.ts.
// Its transport tests assert both reward reads, target addresses and block.
// Claim validation has its own live binding checks in claimRewardOrder.test.ts.
