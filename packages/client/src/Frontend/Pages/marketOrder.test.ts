import { describe, it, expect } from "vitest";
import { parseEther, zeroAddress } from "viem";
import { marketOrder } from "./marketOrder";
const player = "0x0000000000000000000000000000000000000001",
  seller = "0x0000000000000000000000000000000000000002",
  world = "0x0000000000000000000000000000000000000003";
const data = { market: player, nft: seller, token: world } as const;
const item = { id: 33554433n, index: 6, rarity: 5, available: 400n };
const price = parseEther("2345.67");
describe("market copy", () => {
  it.each(["list", "buy", "cancel"])(
    "encodes %s as a main-wallet intent",
    (action) => {
      const row: import("@backend/GameLogic/artifactMarket").Offer =
        action === "list"
          ? item
          : {
              ...item,
              price,
              nonce: 9n,
              seller: action === "buy" ? seller : player,
            };
      const [marker, json] = marketOrder(
        31337,
        world,
        player,
        data,
        row,
        price,
      ).split("\n");
      expect(marker).toBe("DARKFOREST_ARTIFACT_MARKET");
      expect(JSON.parse(json)).toEqual({
        kind: "darkforest-artifact-market",
        version: 1,
        action,
        chainId: 31337,
        world,
        player,
        market: player,
        nft: seller,
        paymentToken: world,
        artifactId: "33554433",
        seller: action === "buy" ? seller : player,
        nonce: action === "list" ? "0" : "9",
        priceWei: "2345670000000000000000",
      });
    },
  );
  it("rejects missing signer, inexact split and price mismatch", () => {
    expect(() =>
      marketOrder(56, world, zeroAddress, data, item, price),
    ).toThrow();
    expect(() => marketOrder(56, world, player, data, item, 101n)).toThrow();
    expect(() =>
      marketOrder(
        56,
        world,
        player,
        data,
        { ...item, price, nonce: 1n, seller },
        price + 100n,
      ),
    ).toThrow();
  });
});
