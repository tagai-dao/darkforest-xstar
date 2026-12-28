import { zeroAddress } from "viem";
import { describe, expect, it, vi } from "vitest";

import { artifactOrder, positionOf, settledRows } from "./artifactOrders";

vi.mock("@backend/BrowserWallet/tagai", () => ({
  localGame: false,
  identity: () => undefined,
}));

const account = "0x0000000000000000000000000000000000000001";
const world = "0x0000000000000000000000000000000000000002";
const row = {
  name: "Wormhole",
  rarity: "common",
  id: "02000001".padStart(64, "0"),
  planetId: "7b".padStart(64, "0"),
  place: "target",
};

describe("artifact requests", () => {
  it("uses the active flight destination and canonical decimal identifiers", () => {
    expect(positionOf(row)).toEqual({
      planetHash: 123n,
      artifactId: 33554433n,
    });
    const order = artifactOrder("claim", 56, world, account, row);
    for (const part of [
      "56",
      world,
      account,
      "123",
      "33554433",
      "df__finalArtifactOwner",
      "claim",
    ])
      expect(order).toContain(part);
    expect(artifactOrder("deposit", 56, world, account, row)).toContain(
      "Portal",
    );
  });
  it("copies the selected NFT and rip for the main signer", () => {
    const cmd = "node artifact-plan.mjs withdraw " + account + " 123 33554433";
    const main = artifactOrder("withdraw", 56, world, account, row);
    expect(main).toContain(cmd + "\n");
    expect(main).not.toContain("--local-world");
    expect(artifactOrder("withdraw", 31337, world, account, row)).toContain(
      cmd + "\n",
    );
  });
  it("omits claimed and foreign artifacts and keeps items held outside the World", () => {
    const stored = { ...row, id: "2", planetId: undefined };
    expect(
      settledRows(
        [row, stored, { ...row, id: "3" }, { ...row, id: "4" }],
        [account, zeroAddress, world],
        account,
      ),
    ).toEqual([{ ...row, claimable: true }, stored]);
    expect(() => settledRows([row], [], account)).toThrow("Incomplete");
  });
  it("refuses truncated identifiers and missing destinations", () => {
    for (const id of ["0", "100000000", "zzz"])
      expect(() => positionOf({ ...row, id })).toThrow();
    expect(() => positionOf({ ...row, planetId: undefined })).toThrow();
  });
});
