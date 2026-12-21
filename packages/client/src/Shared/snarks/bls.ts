import { concatHex, encodeAbiParameters, toHex, type Hex } from "viem";

type ProofWord = string | bigint;

export function encodeBlsProof(words: readonly unknown[]): Hex {
  const [a, b, c] = words as [ProofWord[], ProofWord[][], ProofWord[]];
  // The legacy tuple has reversed Fp2 coefficients. EIP-2537 uses c0 then c1.
  return concatHex(
    [a[0], a[1], b[0][1], b[0][0], b[1][1], b[1][0], c[0], c[1]].map((point) =>
      toHex(BigInt(point), { size: 64 }),
    ),
  );
}

const revealFields = [
  "planetHash",
  "perlin",
  "x",
  "y",
  "mimcHashKey",
  "spaceTypeKey",
  "perlinLengthScale",
  "perlinMirrorX",
  "perlinMirrorY",
] as const;

export function encodeBlsRevealPayload(args: readonly unknown[]): Hex {
  const signals = args[3] as readonly ProofWord[];
  const input = Object.fromEntries(
    revealFields.map((name, i) => [name, BigInt(signals[i])]),
  ) as Record<(typeof revealFields)[number], bigint>;
  return encodeAbiParameters(
    [
      { type: "bytes" },
      {
        type: "tuple",
        components: revealFields.map((name) => ({
          name,
          type: "uint256" as const,
        })),
      },
    ],
    [encodeBlsProof(args), input],
  );
}

const programRoutes: Record<string, string> = {
  initializePlayer: "spawnPlayerBls",
  legacyMove: "moveBls",
  legacyRevealLocation: "revealLocationBls",
  findArtifact: "findArtifactBls",
};

export function seasonProofCall(
  functionName: string,
  args: unknown[],
  bls: boolean,
) {
  if (!bls) return { functionName, args };
  const next = programRoutes[functionName];
  if (next)
    return {
      functionName: next,
      args: [encodeBlsProof(args), ...args.slice(3)],
    };
  if (functionName === "addJunk") {
    return {
      functionName: "addJunkBls",
      args: [args[0], args[1], encodeBlsProof(args[2] as unknown[])],
    };
  }
  if (functionName === "destroy") {
    return {
      functionName: "destroyBls",
      args: [args[0], encodeBlsProof(args[1] as unknown[]), args[2]],
    };
  }
  return { functionName, args };
}
