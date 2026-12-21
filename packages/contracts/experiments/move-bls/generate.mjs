import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const output = new URL("./generated/", import.meta.url);
const vk = JSON.parse(readFileSync(resolve(process.argv[2]), "utf8"));
if (vk.protocol !== "groth16" || vk.curve !== "bls12381" || vk.nPublic !== 11 || vk.IC.length !== 12) {
  throw new Error("Expected a Groth16 BLS12-381 move key with 11 public inputs");
}

const fq = 0x1a0111ea397fe69a4b1ba7b6434bacd764774b84f38512bf6730d2a0f6b0f6241eabfffeb153ffffb9feffffffffaaabn;
const fp = (value) => BigInt(value).toString(16).padStart(128, "0");
const neg = (value) => (fq - BigInt(value)) % fq;
const g1 = ([x, y]) => fp(x) + fp(y);
const g2Neg = ([x, y]) => x.map(fp).join("") + y.map(neg).map(fp).join("");

mkdirSync(output, { recursive: true });
writeFileSync(new URL("MoveBlsKey.sol", output), `// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;

// Generated from local benchmark parameters.
library MoveBlsKey {
  bytes internal constant IC0 = hex"${g1(vk.IC[0])}";
  bytes internal constant IC_MSM = hex"${vk.IC.slice(1).map((p) => g1(p) + "0".repeat(64)).join("")}";
  bytes internal constant ALPHA_NEG_BETA = hex"${g1(vk.vk_alpha_1) + g2Neg(vk.vk_beta_2)}";
  bytes internal constant NEG_GAMMA = hex"${g2Neg(vk.vk_gamma_2)}";
  bytes internal constant NEG_DELTA = hex"${g2Neg(vk.vk_delta_2)}";
}
`);

const source = readFileSync(new URL("../../src/systems/MoveSystem.sol", import.meta.url), "utf8")
  .split("\n//   function move(")[0].trimEnd();
const firstLegacy = source.indexOf("  /**\n   * @notice For backward compatibility");
const endLegacy = source.indexOf("  /**\n   * @notice Reverts", firstLegacy);
if (firstLegacy < 0 || endLegacy < 0 || !source.includes("DFUtils.verify(w, _proof, _input);")) {
  throw new Error("MoveSystem changed. Review prototype integration before measuring.");
}
writeFileSync(new URL("MoveBlsSystem.sol", output), (source.slice(0, firstLegacy) + source.slice(endLegacy))
  .replace('import { Proof } from "libraries/SnarkProof.sol";', `import { VerifyMoveBls } from "../VerifyMoveBls.sol";
import { IBaseWorld } from "@latticexyz/world/src/codegen/interfaces/IBaseWorld.sol";
import { WorldResourceIdLib } from "@latticexyz/world/src/WorldResourceId.sol";`)
  .replace("contract MoveSystem is BaseSystem", "contract MoveBlsSystem is BaseSystem")
  .replace("function move(", "function moveBls(")
  .replaceAll("Proof memory _proof", "bytes calldata _proof")
  .replace("DFUtils.verify(w, _proof, _input);", `bytes memory accepted = IBaseWorld(w).call(
      WorldResourceIdLib.encode("sy", "df", "VerifyMoveBls"),
      abi.encodeCall(VerifyMoveBls.verifyMoveProofBls, (_proof, _input))
    );
    if (!abi.decode(accepted, (bool))) revert InvalidMoveProof();`) + "\n");
