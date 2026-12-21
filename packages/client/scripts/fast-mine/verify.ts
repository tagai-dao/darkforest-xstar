import { spawnSync } from "node:child_process";

import { mimcHash, planetField } from "../../src/Shared/hashing/index.ts";

const output = process.env.DF_MINER_DIR || "/private/tmp/df-fast-mine-31337";
const bin = output + "/hash-worker";
const constants = output + "/mimc-constants.txt";
const bls = process.argv.includes("--bls");
const threshold = planetField(bls).divide(16384);
const key = Number(process.argv[2]);
if (!Number.isSafeInteger(key) || key < 1)
  throw Error("Pass the current World planetHashKey");
const hash = mimcHash(key, bls);
const chunks = [
  [76048, -6016],
  [77216, 3744],
  [75000, 0],
  [68000, 12000],
  [-76000, 1000],
  [1000, -76000],
  [-76000, -1000],
  ...Array.from({ length: 14 }, (_, i) => [76000 - i * 80, 3400 + i * 16]),
];
const result = spawnSync(
  bin,
  [constants, String(key), ...(bls ? ["--bls"] : [])],
  {
    input: chunks.map(([x, y], i) => `${i} ${x} ${y} 16`).join("\n") + "\n",
    encoding: "utf8",
  },
);
if (result.status !== 0) throw Error(result.stderr);
const lines = result.stdout.trim().split("\n").map(JSON.parse);
if (lines.length !== chunks.length) throw Error("chunk count mismatch");
for (let i = 0; i < chunks.length; i++) {
  const [x, y] = chunks[i];
  const expected = [];
  for (let px = x; px < x + 16; px++)
    for (let py = y; py < y + 16; py++) {
      const h = hash(px, py);
      if (h.lesser(threshold))
        expected.push([px, py, h.toString(16).padStart(64, "0")]);
    }
  if (JSON.stringify(lines[i].hits) !== JSON.stringify(expected))
    throw Error(`mismatch in chunk ${i}`);
}
console.log(
  JSON.stringify({
    verifiedChunks: chunks.length,
    verifiedCoordinates: chunks.length * 256,
    planetHits: lines.reduce((n, c) => n + c.hits.length, 0),
  }),
);
