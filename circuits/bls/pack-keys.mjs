import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [assets, destination, mode] = process.argv.slice(2);
if (!assets || !destination || !["local", "ceremony"].includes(mode)) {
  throw new Error(
    "Usage: node pack-keys.mjs ASSET_DIR MANIFEST local|ceremony",
  );
}

const baseField =
  0x1a0111ea397fe69a4b1ba7b6434bacd764774b84f38512bf6730d2a0f6b0f6241eabfffeb153ffffb9feffffffffaaabn;
function fp(value) {
  const n = BigInt(value);
  if (n < 0n || n >= baseField) throw new Error("Coordinate outside BLS Fp");
  return n.toString(16).padStart(128, "0");
}
const g1 = ([x, y]) => fp(x) + fp(y);
const negative = (value) => (baseField - BigInt(value)) % baseField;
const g2Negated = ([x, y]) =>
  x.map(fp).join("") + y.map((value) => fp(negative(value))).join("");

const keys = { benchmarkOnly: mode === "local" };
for (const [circuit, count] of [
  ["init", 9],
  ["move", 11],
  ["reveal", 9],
  ["biomebase", 7],
]) {
  const vk = JSON.parse(readFileSync(join(assets, circuit, "vk.json"), "utf8"));
  if (
    vk.protocol !== "groth16" ||
    vk.curve !== "bls12381" ||
    vk.nPublic !== count ||
    vk.IC.length !== count + 1
  ) {
    throw new Error(`Invalid verification key for ${circuit}`);
  }
  keys[circuit] =
    "0x" +
    g1(vk.vk_alpha_1) +
    g2Negated(vk.vk_beta_2) +
    g2Negated(vk.vk_gamma_2) +
    g2Negated(vk.vk_delta_2) +
    g1(vk.IC[0]) +
    vk.IC.slice(1)
      .map((point) => g1(point) + "0".repeat(64))
      .join("");
}
writeFileSync(destination, JSON.stringify(keys, null, 2) + "\n");
