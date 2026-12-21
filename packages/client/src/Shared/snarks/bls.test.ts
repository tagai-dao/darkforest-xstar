import { decodeAbiParameters, toHex } from "viem";
import { expect, it } from "vitest";

import { encodeBlsRevealPayload, seasonProofCall } from "./bls";

it("encodes the proof in EIP-2537 order and keeps the legacy transaction ABI", () => {
  const snark = [
    ["1", "2"],
    [
      ["4", "3"],
      ["6", "5"],
    ],
    ["7", "8"],
    Array(9).fill("0"),
  ];
  const proof = `0x${Array.from({ length: 8 }, (_, i) => toHex(i + 1, { size: 64 }).slice(2)).join("")}`;
  expect(seasonProofCall("initializePlayer", snark, false)).toEqual({
    functionName: "initializePlayer",
    args: snark,
  });
  expect(seasonProofCall("initializePlayer", snark, true)).toEqual({
    functionName: "spawnPlayerBls",
    args: [proof, snark[3]],
  });
  const [embeddedProof, signals] = decodeAbiParameters(
    [{ type: "bytes" }, { type: "uint256[9]" }],
    encodeBlsRevealPayload(snark),
  );
  expect(embeddedProof).toBe(proof);
  expect(signals).toEqual(Array(9).fill(0n));
});

it("preserves BLS calldata for moves, junk, discovery, reveal and landing", () => {
  const snark = [
    ["1", "2"],
    [
      ["4", "3"],
      ["6", "5"],
    ],
    ["7", "8"],
  ];
  const proof = `0x${Array.from({ length: 8 }, (_, i) => toHex(i + 1, { size: 64 }).slice(2)).join("")}`;
  const signals = Array(11).fill(1n);
  const cargo = "0x1234";
  expect(
    seasonProofCall(
      "legacyMove",
      [...snark, signals, 100n, 2n, 0n, 0n, cargo],
      true,
    ),
  ).toEqual({
    functionName: "moveBls",
    args: [proof, signals, 100n, 2n, 0n, 0n, cargo],
  });
  expect(seasonProofCall("addJunk", [1n, 2n, snark], true)).toEqual({
    functionName: "addJunkBls",
    args: [1n, 2n, proof],
  });
  for (const [name, blsName, count] of [
    ["legacyRevealLocation", "revealLocationBls", 9],
    ["findArtifact", "findArtifactBls", 7],
  ] as const) {
    const inputs = signals.slice(0, count);
    expect(seasonProofCall(name, [...snark, inputs], true)).toEqual({
      functionName: blsName,
      args: [proof, inputs],
    });
  }
  expect(
    seasonProofCall("destroy", [5n, snark, signals.slice(0, 9)], true),
  ).toEqual({
    functionName: "destroyBls",
    args: [5n, proof, signals.slice(0, 9)],
  });
});
