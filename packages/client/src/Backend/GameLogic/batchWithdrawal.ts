import { getMaterialScoreMultiplier } from "@df/gamelogic";
import { locationIdToDecStr } from "@df/serde";
import type { LocationId, MaterialType } from "@df/types";
import { parseUnits } from "viem";

// Missing, blank and zero quantities are omitted. Invalid entries block submission.
export function withdrawalAmount(value?: string): bigint | undefined {
  if (!value) return undefined;
  if (!/^\d{1,18}(?:\.\d{1,3})?$/.test(value)) return 0n;
  return parseUnits(value, 3) || undefined;
}

// Each selected resource must reach 10% of its own capacity in contract units.
export const minimumWithdrawal = (cap: bigint) => (cap + 9n) / 10n;

export type BatchAmount = {
  id: number;
  amount: bigint;
  cap: bigint;
  available: bigint;
};
export function scoreBatch(
  silver: bigint,
  materials: readonly bigint[],
): bigint {
  if (materials.length !== 11 || silver < 0n || materials.some((n) => n < 0n))
    throw Error("Invalid resource amounts");
  return materials.reduce(
    (sum, n, index) =>
      sum + n * BigInt(getMaterialScoreMultiplier((index + 1) as MaterialType)),
    silver,
  );
}
export function batchOrder(
  planet: LocationId,
  rows: BatchAmount[],
  fee: bigint,
) {
  const amounts = Array<bigint>(12).fill(0n);
  for (const { id, amount, cap, available } of rows) {
    if (
      !Number.isInteger(id) ||
      id < 0 ||
      id > 11 ||
      amounts[id] !== 0n ||
      amount <= 0n ||
      cap <= 0n ||
      amount > available ||
      amount < minimumWithdrawal(cap)
    )
      throw Error("Invalid withdrawal selection");
    amounts[id] = amount;
  }
  const [silver, ...materials] = amounts;
  const score = scoreBatch(silver, materials);
  if (!score) throw Error("Empty withdrawal");
  const order = {
    kind: "darkforest-withdraw-resources",
    call: "df__withdrawResources",
    planetHash: locationIdToDecStr(planet),
    silver: String(silver),
    amounts: materials.map(String),
    points: String(score),
    entryFeeWei: String(fee),
  };
  return {
    score,
    text: "DARKFOREST_WITHDRAW_RESOURCES\n" + JSON.stringify(order),
  };
}
