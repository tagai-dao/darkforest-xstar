import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";

const [assetsPath, output, scenario] = process.argv.slice(2);
if (!scenario)
  throw new Error("Usage: node prove-e2e.mjs ASSETS OUTPUT_JSON SCENARIO_JSON");
const assets = resolve(assetsPath);
const { groth16 } = createRequire(join(assets, "package.json"))("snarkjs");
const {
  home,
  target,
  planetHashKey,
  spaceTypeKey,
  biomeBaseKey,
  perlinLengthScale,
} = JSON.parse(readFileSync(scenario, "utf8"));
const base = {
  PLANETHASH_KEY: String(planetHashKey),
  SCALE: String(perlinLengthScale),
  xMirror: "0",
  yMirror: "0",
};
const space = { ...base, SPACETYPE_KEY: String(spaceTypeKey) };
const originSquare = ({ x, y }) => String(x ** 2 + y ** 2);
const location = ({ x, y }) => ({ x: String(x), y: String(y) });
const radius = "100000";
const fp = (word) => BigInt(word).toString(16).padStart(128, "0");

async function prove(circuit, input) {
  const folder = join(assets, circuit);
  const key = JSON.parse(readFileSync(join(folder, "vk.json"), "utf8"));
  const { proof, publicSignals } = await groth16.fullProve(
    input,
    join(folder, "circuit_js", "circuit.wasm"),
    join(folder, "circuit.zkey"),
  );
  if (!(await groth16.verify(key, publicSignals, proof)))
    throw new Error(`Could not verify ${circuit}`);
  console.log(`Generated and verified ${circuit}`);
  const uncompressed = [
    ...proof.pi_a.slice(0, 2),
    ...proof.pi_b.slice(0, 2).flat(),
    ...proof.pi_c.slice(0, 2),
  ];
  return {
    proof: "0x" + uncompressed.map(fp).join(""),
    signals: publicSignals,
  };
}

const distance = Math.ceil(Math.hypot(home.x - target.x, home.y - target.y));
const fixtures = {
  init: await prove("init", {
    ...space,
    ...location(home),
    r: String(Math.floor(Math.hypot(home.x, home.y)) + 1),
    targetDistFromOriginSquare: originSquare(home),
  }),
  move: await prove("move", {
    ...space,
    x1: String(home.x),
    y1: String(home.y),
    x2: String(target.x),
    y2: String(target.y),
    r: radius,
    distMax: String(distance),
    targetDistFromOriginSquare: originSquare(target),
  }),
  revealHome: await prove("reveal", { ...space, ...location(home) }),
  revealTarget: await prove("reveal", { ...space, ...location(target) }),
  biomebaseHome: await prove("biomebase", {
    ...base,
    ...location(home),
    BIOMEBASE_KEY: String(biomeBaseKey),
  }),
  biomebase: await prove("biomebase", {
    ...base,
    ...location(target),
    BIOMEBASE_KEY: String(biomeBaseKey),
  }),
};
if (
  (home.hash &&
    BigInt("0x" + home.hash) !== BigInt(fixtures.init.signals[0])) ||
  (target.hash &&
    BigInt("0x" + target.hash) !== BigInt(fixtures.move.signals[1]))
)
  throw new Error("Explorer hash mismatch");
if (
  fixtures.init.signals[0] !== fixtures.move.signals[0] ||
  fixtures.move.signals[1] !== fixtures.biomebase.signals[0] ||
  fixtures.revealHome.signals[0] !== fixtures.init.signals[0] ||
  fixtures.revealTarget.signals[0] !== fixtures.move.signals[1]
)
  throw new Error("Circuit hash mismatch");
writeFileSync(output, JSON.stringify(fixtures, null, 2) + "\n");
process.exit(0);
