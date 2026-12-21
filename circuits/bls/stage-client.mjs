import { createRequire } from "node:module";
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  renameSync,
  mkdtempSync,
  rmSync,
} from "node:fs";
import { resolve, join, dirname } from "node:path";

const [source, destination] = process.argv.slice(2);
if (!source || !destination)
  throw new Error("Usage: node stage-client.mjs ASSET_DIR NEW_OUTPUT_DIR");
const assets = resolve(source);
const require = createRequire(join(assets, "package.json"));
const build = dirname(require.resolve("snarkjs"));
const runtime = readFileSync(join(build, "snarkjs.min.js"), "utf8");
if (
  JSON.parse(readFileSync(join(build, "../package.json"), "utf8")).version !==
  "0.7.6"
)
  throw new Error("Expected snarkjs 0.7.6");
mkdirSync(dirname(destination), { recursive: true });
const tmp = mkdtempSync(destination + ".staging-");
function write(name, bytes) {
  if (!bytes.length || bytes.length > 25 * 1024 * 1024)
    throw new Error("Invalid asset size: " + name);
  writeFileSync(join(tmp, name), bytes);
}
try {
  write("snarkjs.mjs", runtime + "\nexport const groth16 = snarkjs.groth16;\n");
  for (const circuit of ["init", "move", "reveal", "biomebase"]) {
    const dir = join(assets, circuit);
    const key = readFileSync(join(dir, "circuit.zkey"));
    write(
      circuit + ".wasm",
      readFileSync(join(dir, "circuit_js/circuit.wasm")),
    );
    if (circuit === "move") {
      const offset = 16 * 1024 * 1024;
      write("move.zkey.0", key.subarray(0, offset));
      write("move.zkey.1", key.subarray(offset));
    } else write(circuit + ".zkey", key);
  }
  renameSync(tmp, destination);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
