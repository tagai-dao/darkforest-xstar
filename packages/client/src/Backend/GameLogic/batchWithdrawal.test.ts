import { describe, it, expect } from "vitest";
import type { LocationId } from "@df/types";
import { batchOrder, scoreBatch, withdrawalAmount } from "./batchWithdrawal";
const id = "2a".padStart(64, "0") as LocationId;
const row = (id: number, amount = 40000n) => ({
  id,
  amount,
  cap: 200000n,
  available: 100000n,
});
describe("batch withdrawal", () => {
  it("skips blank and zero quantities without dropping a single selection", () => {
    const rows = [undefined, "", "0", "40", "0.000"].flatMap((v, i) => {
      const amount = withdrawalAmount(v);
      return amount === undefined ? [] : [row(i, amount)];
    });
    const order = JSON.parse(batchOrder(id, rows, 7n).text.split("\n")[1]);
    expect(order.silver).toBe("0");
    expect(order.amounts).toEqual(
      Array.from({ length: 11 }, (_, i) => (i === 2 ? "40000" : "0")),
    );
  });
  it("keeps malformed and below-minimum amounts invalid", () => {
    for (const v of ["-1", "40.0001", "19.999", "1e2"]) {
      const amount = withdrawalAmount(v);
      expect(amount).toBeDefined();
      expect(() => batchOrder(id, [row(0), row(3, amount)], 7n)).toThrow();
    }
  });
  it("accepts exactly 10% per resource and rounds fractional minimums up", () => {
    expect(batchOrder(id, [row(0, 20000n), row(3, 20000n)], 0n).score).toBe(
      2420000n,
    );
    const odd = { ...row(3, 20000n), cap: 200001n };
    expect(() => batchOrder(id, [odd], 0n)).toThrow();
    expect(batchOrder(id, [{ ...odd, amount: 20001n }], 0n).score).toBe(
      2400120n,
    );
  });
  it("encodes one order in fixed material order, accounting for silver once", () => {
    const { score, text } = batchOrder(id, [row(9), row(3), row(0)], 7n);
    expect(score).toBe(16840000n);
    const order = JSON.parse(text.split("\n")[1]);
    expect(order).toMatchObject({
      call: "df__withdrawResources",
      planetHash: "42",
      silver: "40000",
      points: "16840000",
      entryFeeWei: "7",
    });
    expect(order.amounts).toEqual(
      Array.from({ length: 11 }, (_, i) =>
        [2, 8].includes(i) ? "40000" : "0",
      ),
    );
  });
  it("handles all material slots, fractional quantities and single selections", () => {
    expect(batchOrder(id, [row(0, 40001n)], 0n).score).toBe(40001n);
    expect(batchOrder(id, [row(11, 40001n)], 0n).score).toBe(24000600n);
    expect(scoreBatch(0n, Array(11).fill(1n))).toBe(2545n);
  });
  it("rejects bad slots, duplicates, under-minimum, overdraws and empty batches", () => {
    for (const rows of [
      [],
      [row(12)],
      [row(-1)],
      [row(3), row(3)],
      [row(0), row(9, 19999n)],
      [row(1, 100001n)],
    ])
      expect(() => batchOrder(id, rows, 0n)).toThrow();
    expect(() => scoreBatch(1n, [0n])).toThrow();
  });
});
