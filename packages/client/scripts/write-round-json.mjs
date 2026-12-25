import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { productionRoundInfo } from "./round-info.mjs";

const dest = join(dirname(fileURLToPath(import.meta.url)), "../public/round.json");
writeFileSync(dest, JSON.stringify(productionRoundInfo(), null, 2) + "\n");
