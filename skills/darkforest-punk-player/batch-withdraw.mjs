// Offline order builder. All input amounts are integer contract units (1000 per display unit).
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
const multipliers = [
  105n,
  110n,
  120n,
  130n,
  150n,
  180n,
  200n,
  250n,
  300n,
  400n,
  600n,
];
function uint(value) {
  if (!/^(0|[1-9][0-9]{0,77})$/.test(value) || BigInt(value) >= 2n ** 256n)
    throw Error("Expected a uint256 in decimal");
  return BigInt(value);
}
export function buildWithdrawal(planetHash, entryFeeWei, pairs) {
  if (!uint(planetHash)) throw Error("Invalid rip");
  const values = Array(12).fill(0n);
  for (const pair of pairs) {
    const fields = pair.split("=");
    if (fields.length !== 2) throw Error("Use resourceId=amount");
    const id = Number(uint(fields[0])),
      amount = uint(fields[1]);
    if (id > 11 || !amount || values[id])
      throw Error("Unknown, empty or duplicated resource");
    values[id] = amount;
  }
  const [silver, ...amounts] = values;
  const points = amounts.reduce(
    (sum, n, i) => sum + n * multipliers[i],
    silver,
  );
  if (!points || points >= 2n ** 256n) throw Error("Invalid total");
  return {
    kind: "darkforest-withdraw-resources",
    call: "df__withdrawResources",
    planetHash,
    silver: String(silver),
    amounts: amounts.map(String),
    points: String(points),
    entryFeeWei: String(uint(entryFeeWei)),
  };
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const [planet, fee, ...pairs] = process.argv.slice(2);
  console.log(
    "DARKFOREST_WITHDRAW_RESOURCES\n" +
      JSON.stringify(buildWithdrawal(planet, fee, pairs)),
  );
}
