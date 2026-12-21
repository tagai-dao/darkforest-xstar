/**
 * Copy repo skills/darkforest-punk-player into public/ so CF Pages serves each file.
 * Also writes manifest.json and a directory index so the folder URL is not SPA 404.
 */
import {
  cpSync,
  statSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { createPublicClient, http } from "viem";
import { bsc } from "viem/chains";
import { loadRoundMap } from "./round-map.mjs";
import { roundMap as legacy } from "../../../skills/darkforest-punk-player/round-map.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const clientRoot = join(here, "..");
const src = join(clientRoot, "../../skills/darkforest-punk-player");
const dest = join(clientRoot, "public/skills/darkforest-punk-player");

const worlds = JSON.parse(
  readFileSync(join(clientRoot, "../contracts/worlds.json"), "utf8"),
);
const world = worlds["56"].address.toLowerCase();
if (!/^0x[0-9a-f]{40}$/.test(world) || BigInt(world) === 0n)
  throw new Error("Missing BSC World");
const templateWorld = legacy.world;
let origin;
let map = legacy;
if (world !== templateWorld) {
  origin = new URL(process.env.DF_GAME_ORIGIN);
  if (origin.protocol !== "https:")
    throw new Error("Expected HTTPS game origin");
  map = await loadRoundMap(
    createPublicClient({
      chain: bsc,
      transport: http(
        process.env.BSC_RPC_URL || "https://bsc-rpc.publicnode.com",
      ),
    }),
    world,
  );
  if (map.bls) {
    const assets = join(clientRoot, "public/zk/bls12-381");
    const files = [
      "snarkjs.mjs",
      ...["init", "move", "reveal", "biomebase"].flatMap((name) => [
        name + ".wasm",
        ...(name === "move"
          ? ["move.zkey.0", "move.zkey.1"]
          : [name + ".zkey"]),
      ]),
    ];
    for (const name of files) {
      const size = statSync(join(assets, name)).size;
      if (!size || size > 25 * 1024 * 1024)
        throw new Error("Invalid BLS asset size: " + name);
    }
  }
  if (
    map.planetHashKey === legacy.planetHashKey ||
    map.spaceTypeKey === legacy.spaceTypeKey ||
    map.biomeBaseKey === legacy.biomeBaseKey
  )
    throw new Error("New World reuses StarLink map keys");
}
mkdirSync(dest, { recursive: true });
cpSync(src, dest, { recursive: true });
writeFileSync(
  join(dest, "round-map.mjs"),
  "export const roundMap = " + JSON.stringify(map, null, 2) + ";\n",
);

// The distributed explorer runs with Node alone and uses the game's actual hashing and patterns.
await build({
  configFile: false,
  publicDir: false,
  logLevel: "warn",
  build: {
    target: "node22",
    minify: "esbuild",
    emptyOutDir: false,
    outDir: dest,
    lib: {
      entry: join(src, "explore.mjs"),
      formats: ["es"],
      fileName: () => "explore.mjs",
    },
    rollupOptions: {
      external: (id) =>
        id.startsWith("node:") ||
        id === "./board-writer.mjs" ||
        id === "./round-map.mjs",
    },
  },
});

// Share the same verified PoolKey, quote and router encoding with the browser.
await build({
  configFile: false,
  publicDir: false,
  logLevel: "warn",
  resolve: { alias: { "@frontend": join(clientRoot, "src/Frontend") } },
  build: {
    target: "node22",
    emptyOutDir: false,
    outDir: dest,
    lib: {
      entry: join(here, "direct-buy.ts"),
      formats: ["es"],
      fileName: () => "direct-buy.mjs",
    },
    rollupOptions: {
      output: { inlineDynamicImports: true },
      external: (id) => id.startsWith("node:"),
    },
  },
});

const publishedFiles = readdirSync(src)
  .filter((name) => name.endsWith(".md") || name.endsWith(".mjs"))
  .concat("direct-buy.mjs")
  .sort();

// Publish the trusted deployment with the helpers, never from an order supplied by a player.
if (world !== templateWorld) {
  for (const name of publishedFiles) {
    const path = join(dest, name);
    const contents = readFileSync(path, "utf8");
    const bound = contents
      .replace(new RegExp(templateWorld, "gi"), world)
      .replaceAll("https://starlinkdf.tagai.fun", origin.origin);
    if (contents !== bound) writeFileSync(path, bound);
  }
}

const version = readFileSync(join(dest, "SKILL.md"), "utf8").match(
  /^version: (\d+\.\d+\.\d+)$/m,
)?.[1];
if (!version) throw Error("Missing Skill version");
const manifest = {
  name: "darkforest-punk-player",
  version,
  description:
    "BSC Dark Forest player skill. Entry is SKILL.md; fetch every path in files.",
  basePath: "/skills/darkforest-punk-player/",
  entry: "SKILL.md",
  files: publishedFiles,
};

writeFileSync(
  join(dest, "manifest.json"),
  `${JSON.stringify(manifest, null, 2)}\n`,
);

const links = [
  ["manifest.json", "manifest.json"],
  ...publishedFiles.map((name) => [name, name]),
]
  .map(
    ([href, label]) =>
      `  <li><a href="./${href}">${label}</a>${href === "SKILL.md" ? " (entry)" : ""}</li>`,
  )
  .join("\n");

const indexHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>darkforest-punk-player</title>
  <style>
    body { font: 16px/1.5 system-ui, sans-serif; max-width: 40rem; margin: 2rem auto; padding: 0 1rem; }
    a { color: #0a7; }
  </style>
</head>
<body>
  <h1>darkforest-punk-player</h1>
  <p>Agent skill package. Start at <a href="./SKILL.md">SKILL.md</a>, or read <a href="./manifest.json">manifest.json</a> and fetch every file.</p>
  <ul>
${links}
  </ul>
</body>
</html>
`;

writeFileSync(join(dest, "index.html"), indexHtml);
console.log(
  `synced skill → public (${publishedFiles.length} skill files + manifest.json + index.html)`,
);
