// MUD deployment and test entry point. Keep the installed CLI and shared node_modules unchanged.
import { register } from "node:module";
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function testGenesis() {
  const address = "0xcA11bde05977b3631167028862bE2a173976CA11";
  const directory = mkdtempSync(join(tmpdir(), "df-test-node-"));
  const path = join(directory, "genesis.json");
  process.on("exit", () => rmSync(directory, { recursive: true, force: true }));
  const code = readFileSync(new URL("./multicall3.bytecode", import.meta.url), "utf8").trim();
  writeFileSync(
    path,
    JSON.stringify({
      config: { chainId: 31337 },
      timestamp: "0x" + Math.floor(Date.now() / 1000).toString(16),
      gasLimit: "0x1c9c380",
      difficulty: "0x0",
      alloc: { [address]: { code, balance: "0x0" } },
    }),
  );
  return path;
}
const cli = new URL("../node_modules/@latticexyz/cli/dist/mud.js", import.meta.url);
if (!readFileSync(cli, "utf8").includes("./commands-U4P2MBFY.js"))
  throw Error("Review the Multicall3 adapter for this CLI build");
register("./mud-multicall.mjs", import.meta.url, {
  data: { genesis: process.argv[2] === "test" ? testGenesis() : undefined },
});
await import(cli.href);
