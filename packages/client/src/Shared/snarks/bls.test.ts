import { decodeAbiParameters, toHex } from "viem";
import { expect, it } from "vitest";

import { encodeBlsRevealPayload, seasonProofCall } from "./bls";

it("encodes the proof in EIP-2537 order and keeps the legacy transaction ABI", () => {
  const snark = [["1", "2"], [["4", "3"], ["6", "5"]], ["7", "8"], Array(9).fill("0")];
  const proof = `0x${Array.from({ length: 8 }, (_, i) => toHex(i + 1, { size: 64 }).slice(2)).join("")}`;
  expect(seasonProofCall("initializePlayer", snark, false)).toEqual({
    functionName: "initializePlayer", args: snark,
  });
  expect(seasonProofCall("initializePlayer", snark, true)).toEqual({
    functionName: "spawnPlayerBls", args: [proof, snark[3]],
  });
  const [embeddedProof, signals] = decodeAbiParameters(
    [{ type: "bytes" }, { type: "uint256[9]" }], encodeBlsRevealPayload(snark),
  );
  expect(embeddedProof).toBe(proof);
  expect(signals).toEqual(Array(9).fill(0n));
});
