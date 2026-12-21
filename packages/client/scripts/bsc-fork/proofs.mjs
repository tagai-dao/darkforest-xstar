// Generate real proofs offline from a local rehearsal's map and staged BLS browser files.
import { strict as assert } from "node:assert";
import { readFileSync, writeFileSync, existsSync, renameSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  mimcHash,
  modPBigInt,
  perlin,
  planetField,
} from "../../src/Shared/hashing/index.ts";
import blsEncoding from "../../src/Shared/snarks/bls.ts";
import snarks from "../../src/Shared/snarks/index.ts";

const [scenarioFile, assetDir, output] = process.argv.slice(2);
if (!output) throw Error("Expected SCENARIO_JSON BLS_ASSETS OUTPUT_JSON");
const scenario = JSON.parse(readFileSync(scenarioFile, "utf8"));
const {
  points,
  planetHashKey,
  spaceTypeKey,
  biomeBaseKey,
  perlinLengthScale,
  routes,
} = scenario;
const { groth16 } = await import(
  pathToFileURL(resolve(assetDir, "snarkjs.mjs")).href
);
const hash = mimcHash(planetHashKey, true);
const options = {
  floor: true,
  scale: perlinLengthScale,
  bls: true,
  mirrorX: false,
  mirrorY: false,
};
const planetLimit = planetField(true).divide(16384);
for (const point of Object.values(points)) {
  const h = hash(point.x, point.y);
  assert(h.lesser(planetLimit), "Invalid coordinate for this map");
  point.id = h.toString();
  point.space = perlin(point, { ...options, key: spaceTypeKey });
  point.biome = perlin(point, { ...options, key: biomeBaseKey });
}
const proofSet = existsSync(output)
  ? JSON.parse(readFileSync(output, "utf8"))
  : { scenario, proofs: {} };
assert.deepEqual(
  proofSet.scenario,
  scenario,
  "Use a fresh proof directory per World",
);
const common = {
  PLANETHASH_KEY: String(planetHashKey),
  SCALE: String(perlinLengthScale),
  xMirror: "0",
  yMirror: "0",
};
const space = { ...common, SPACETYPE_KEY: String(spaceTypeKey) };
const coord = (n) => modPBigInt(n, true).toString();
const square = (p) => String(p.x ** 2 + p.y ** 2);
const assets = new Map();
const read = (file) => readFileSync(join(assetDir, file));
async function prove(name, circuit, input, expected) {
  if (proofSet.proofs[name]) return;
  if (!assets.has(circuit)) {
    const zkey =
      circuit === "move"
        ? Buffer.concat([read("move.zkey.0"), read("move.zkey.1")])
        : read(circuit + ".zkey");
    assets.set(circuit, [read(circuit + ".wasm"), zkey]);
  }
  const { proof, publicSignals } = await groth16.fullProve(
    input,
    ...assets.get(circuit),
  );
  assert.deepEqual(publicSignals, expected.map(String), name);
  proofSet.proofs[name] = {
    proof: blsEncoding.encodeBlsProof(
      snarks.buildContractCallArgs(proof, publicSignals),
    ),
    signals: publicSignals,
  };
  writeFileSync(output + ".writing", JSON.stringify(proofSet));
  renameSync(output + ".writing", output);
  console.log("proved", name);
}
for (const name of scenario.homes) {
  const p = points[name];
  const r = String(Math.floor(Math.hypot(p.x, p.y)) + 1);
  await prove(
    "spawn:" + name,
    "init",
    {
      ...space,
      x: coord(p.x),
      y: coord(p.y),
      r,
      targetDistFromOriginSquare: square(p),
    },
    [
      p.id,
      p.space,
      r,
      planetHashKey,
      spaceTypeKey,
      perlinLengthScale,
      0,
      0,
      square(p),
    ],
  );
}
for (const [name, p] of Object.entries(points)) {
  const position = { x: coord(p.x), y: coord(p.y) };
  await prove(
    "biome:" + name,
    "biomebase",
    { ...common, ...position, BIOMEBASE_KEY: String(biomeBaseKey) },
    [p.id, p.biome, planetHashKey, biomeBaseKey, perlinLengthScale, 0, 0],
  );
  if (scenario.reveals.includes(name))
    await prove("reveal:" + name, "reveal", { ...space, ...position }, [
      p.id,
      p.space,
      position.x,
      position.y,
      planetHashKey,
      spaceTypeKey,
      perlinLengthScale,
      0,
      0,
    ]);
}
for (const [source, target] of routes) {
  const a = points[source],
    b = points[target];
  const distance = String(Math.ceil(Math.hypot(a.x - b.x, a.y - b.y)));
  await prove(
    source + ":" + target,
    "move",
    {
      ...space,
      x1: coord(a.x),
      y1: coord(a.y),
      x2: coord(b.x),
      y2: coord(b.y),
      r: "100000",
      distMax: distance,
      targetDistFromOriginSquare: square(b),
    },
    [
      a.id,
      b.id,
      b.space,
      100000,
      distance,
      planetHashKey,
      spaceTypeKey,
      perlinLengthScale,
      0,
      0,
      square(b),
    ],
  );
}
process.exit(0);
