import { describe, it, expect } from "vitest";
import { zeroHash } from "viem";
import { browserAction, mergeActions, historyKey } from "./history";

describe("browser wallet action log", () => {
  it("uses the active network for fork history", async () => {
    const { chain } = await import("./session");
    const scope = { world: "0xAB", player: "0xCD" } as const;
    const original = chain.chain.id;
    Object.assign(chain.chain, { id: 31337 });
    try {
      expect(historyKey(scope)).toBe("31337:0xab:0xcd");
    } finally {
      Object.assign(chain.chain, { id: original });
    }
  });
  it("deduplicates the receipt and Agent copy and preserves the order of unrelated entries", () => {
    const tx = ("0x" + "a".repeat(64)) as typeof zeroHash;
    const pending = browserAction("withdrawMaterial", tx, {
      planetHash: "123",
      amount: "5000",
      materialType: 3,
    });
    const confirmed = { ...pending, status: "success" as const };
    const first = { action: "spawn", time: "2020-03-04T01:00:00Z" };
    const last = { action: "upgrade", time: "2100-03-04T01:00:00Z" };
    expect(
      mergeActions(
        [first, { action: "withdraw-material", tx: tx.toUpperCase() }, last],
        [pending, confirmed],
      ),
    ).toEqual([first, confirmed, last]);
    expect(confirmed).toMatchObject({
      action: "withdraw-material",
      from: "123",
      amount: "5000",
      material: 3,
    });
  });
  it("records each foundry transaction separately without the private circuit inputs", () => {
    const order = {
      planetHash: "123",
      circuit: { x: "secret" },
      biomebase: "private",
    };
    const scan = browserAction("prospectPlanet", zeroHash, order);
    const find = browserAction("findingArtifact", "0x11", order);
    expect(mergeActions([], [scan, find]).map((x) => x.action)).toEqual([
      "prospect",
      "find-artifact",
    ]);
    expect(scan).not.toHaveProperty("circuit");
    expect(find).not.toHaveProperty("biomebase");
  });
  it("records clear and artifact cargo under the player", () => {
    expect(
      browserAction("clearJunk", zeroHash, { planetHash: "42" }),
    ).toMatchObject({ action: "clear-junk", from: "42" });
    expect(
      browserAction("moveBls", zeroHash, {
        artifactId: "7",
        population: "1000",
      }),
    ).toMatchObject({ action: "move", item: "7", amount: "1000" });
  });
  it("isolates worlds and players and retains both ends of a move", () => {
    const player = "0x1234",
      world = "0xabcd";
    expect(historyKey({ world, player })).not.toBe(
      historyKey({ player: world, world }),
    );
    expect(historyKey({ world, player })).not.toBe(
      historyKey({ world: player, player }),
    );
    expect(
      browserAction("move", zeroHash, {
        fromHash: "123",
        toHash: "456",
        population: "10000",
      }),
    ).toMatchObject({
      from: "123",
      to: "456",
      amount: "10000",
      status: "pending",
    });
  });
});
