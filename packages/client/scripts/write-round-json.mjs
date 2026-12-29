import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { productionRoundInfo } from "./round-info.mjs";

const dest = join(
  dirname(fileURLToPath(import.meta.url)),
  "../public/round.json",
);
const info = productionRoundInfo();
if (process.argv.includes("--require-live") && !info.world)
  throw Error("BSC 第 1 局尚未配置，请先核对 worlds.json 和 rounds.json");
writeFileSync(dest, JSON.stringify(info, null, 2) + "\n");
