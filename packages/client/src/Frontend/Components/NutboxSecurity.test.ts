import type { LocationId } from "@df/types";
import { afterEach, describe, expect, it, vi } from "vitest";

import playerSkill from "../../../../../skills/darkforest-punk-player/SKILL.md?raw";

import {
  formatBuySilverOrder,
  formatClaimCommunityOrder,
  formatClaimRewardsOrder,
} from "../../Backend/GameLogic/moveOrder";
import { PublicGameStatus } from "./PublicGameStatus";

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

type RewardQuery = {
  address: string;
  functionName: string;
  args?: readonly unknown[];
};

type RewardBatch = {
  blockNumber?: bigint;
  multicallAddress?: string;
  contracts: RewardQuery[];
};

const effectHarness = vi.hoisted(() => ({
  effects: [] as {
    run: () => void | (() => void);
    dependencies?: readonly unknown[];
  }[],
  values: [] as unknown[],
  ui: { getAccount: vi.fn() },
  client: {
    chain: {
      id: 31337,
      contracts: { multicall3: { address: "", blockCreated: 1 } },
    },
    getBlock: vi.fn(),
    readContract: vi.fn(),
    multicall: vi.fn(),
  },
  config: { scoreStakingPool: "", community: "" },
}));

// Capture effects directly so the existing inline reward loader runs without a browser or RPC.
vi.mock("react", async (load) => ({
  ...(await load<typeof import("react")>()),
  useState: (initial?: unknown) => [
    typeof initial === "function" ? initial() : initial,
    (value: unknown) => effectHarness.values.push(value),
  ],
  useRef: (current?: unknown) => ({ current }),
  useEffect: (
    run: () => void | (() => void),
    dependencies?: readonly unknown[],
  ) => {
    effectHarness.effects.push({ run, dependencies });
  },
}));
vi.mock("@df/gamelogic", () => ({ formatWholeToken: () => "" }));
vi.mock("@latticexyz/react", () => ({
  useComponentValue: () => effectHarness.config,
}));
vi.mock("@latticexyz/store-sync/recs", () => ({ singletonEntity: "fixture" }));
vi.mock("@mud/MUDContext", () => ({
  useMUD: () => ({
    network: { publicClient: effectHarness.client },
    components: { DFXStarConfig: {} },
  }),
}));
vi.mock("../Game/Viewport", () => ({ default: {} }));
vi.mock("../Utils/AppHooks", () => ({ useUIManager: () => effectHarness.ui }));
vi.mock("./BuyJunkOrderPanel", () => ({ BuyJunkOrderPanel: () => null }));
vi.mock("./OwnedPlanetsPanel", () => ({
  heldByAccount: () => [],
  MATERIAL_NAME: {},
  OwnedArtifactsPanel: () => null,
  OwnedPlanetsPanel: () => null,
}));

const FIXTURE_ACCOUNT = "0x0000000000000000000000000000000000000105";
const FIXTURE_MULTICALL = "0xcA11bde05977b3631167028862bE2a173976CA11";
const FIXTURE_BLOCK = 7n;
const UNRELATED_COMMUNITY = "0x0000000000000000000000000000000000000106";

async function runRewardEffect(communityBinding?: string) {
  effectHarness.effects.length = 0;
  effectHarness.values.length = 0;
  effectHarness.config.scoreStakingPool = FIXTURE_POOL;
  effectHarness.config.community = FIXTURE_COMMUNITY;
  effectHarness.ui.getAccount.mockReturnValue(FIXTURE_ACCOUNT);
  const client = effectHarness.client;
  client.chain.contracts.multicall3.address = FIXTURE_MULTICALL;
  client.getBlock.mockReset().mockResolvedValue({ number: FIXTURE_BLOCK });
  client.readContract.mockReset().mockResolvedValue(100n);
  client.multicall
    .mockReset()
    .mockImplementation(async ({ contracts }: RewardBatch) =>
      contracts.map(({ functionName }) => {
        if (functionName === "getCommunity") {
          return communityBinding
            ? { status: "success", result: communityBinding }
            : { status: "failure", error: new Error("missing community") };
        }
        if (functionName === "world") {
          return { status: "success", result: FIXTURE_WORLD };
        }
        return { status: "success", result: 100n };
      }),
    );
  vi.stubGlobal("window", { setInterval: vi.fn(), clearInterval: vi.fn() });
  PublicGameStatus({ homeReady: true, onOpenGuide: () => undefined });
  const rewardEffect = effectHarness.effects.find(({ dependencies }) =>
    dependencies?.includes(client),
  );
  expect(
    rewardEffect,
    "Reward effect should subscribe to the active client",
  ).toBeDefined();
  const cleanup = rewardEffect?.run();
  try {
    await vi.waitFor(() =>
      expect(effectHarness.values.length).toBeGreaterThan(0),
    );
  } finally {
    cleanup?.();
  }
  return client;
}

describe("Nutbox reward status with a mock chain client", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads both amounts against the configured pool via a pinned chain Multicall3", async () => {
    const client = await runRewardEffect(FIXTURE_COMMUNITY);
    expect
      .soft(client.readContract, "No independent RPC reads or fallback")
      .not.toHaveBeenCalled();
    expect
      .soft(client.getBlock, "Resolve one snapshot before batching")
      .toHaveBeenCalledTimes(1);
    const calls = client.multicall.mock.calls.map(
      ([request]) => request as RewardBatch,
    );
    expect
      .soft(calls.length, "Run the batch against the chain's Multicall3")
      .toBeGreaterThan(0);
    for (const request of calls) {
      expect(request.blockNumber).toBe(FIXTURE_BLOCK);
      expect(request.multicallAddress).toBe(FIXTURE_MULTICALL);
    }
    const amounts = calls.flatMap(({ contracts }) =>
      contracts.filter(({ functionName }) =>
        ["getPendingExternalRewards", "getPendingCommunityRewards"].includes(
          functionName,
        ),
      ),
    );
    expect(amounts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          address: FIXTURE_POOL,
          functionName: "getPendingExternalRewards",
          args: [FIXTURE_ACCOUNT],
        }),
        expect.objectContaining({
          address: FIXTURE_POOL,
          functionName: "getPendingCommunityRewards",
          args: [FIXTURE_ACCOUNT],
        }),
      ]),
    );
  });

  it.each([
    ["mismatched", UNRELATED_COMMUNITY],
    ["unavailable", undefined],
  ])(
    "does not expose a Community claim when the pool binding is %s",
    async (_kind, binding) => {
      await runRewardEffect(binding);
      expect(effectHarness.values).not.toContainEqual(
        expect.objectContaining({
          community: FIXTURE_COMMUNITY,
          communityPending: 100n,
        }),
      );
    },
  );
});
