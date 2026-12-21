// Mine a three-planet BLS route on the current random map. All search work is local.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { getAddress } from "viem";
import { start } from "./chain.mjs";
import { context } from "./bind.mjs";

const [address, path] = process.argv.slice(2);
const dir = process.env.DF_MINER_DIR;
assert(
  dir && address && path,
  "Expected DF_MINER_DIR, World and output filename",
);
const world = getAddress(address);
await start();
const {
  keys: [planetHashKey, biomeBaseKey, spaceTypeKey, perlinLengthScale],
} = await context(world);
const homes = [],
  shops = [],
  rips = [];
const within = (p, q, range) => Math.hypot(p.x - q.x, p.y - q.y) <= range;
let next = 0,
  route;
const width = 96;
const limit = width * width * 6;
function examine([x, y, digest]) {
  const radius = Math.hypot(x, y);
  if (radius <= 75000 || radius >= 87500) return;
  const raw = BigInt("0x" + digest);
  const levelBits = Number(raw & 0xffffffn);
  const typeByte = Number((raw >> 24n) & 255n);
  if (levelBits >= 4194292) homes.push({ x, y });
  else if (levelBits >= 1048561) {
    if (typeByte >= 240) rips.push({ x, y });
    else if (typeByte < 208) shops.push({ x, y });
  }
  for (const shop of shops) {
    const far = rips.find((p) => within(p, shop, 220));
    if (!far) continue;
    const a = homes.find((p) => within(p, shop, 145));
    if (a) return { a, shop, far };
  }
}
async function mine() {
  const child = spawn(
    join(dir, "hash-worker"),
    [join(dir, "mimc-constants.txt"), String(planetHashKey), "--bls"],
    { stdio: ["pipe", "pipe", "inherit"] },
  );
  const finished = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) =>
      code === 0 ? resolve() : reject(Error("Mining failed with " + code)),
    );
  });
  const read = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  try {
    while (!route && next < limit) {
      const id = next++;
      const x = -81968 + (id % width) * 16;
      const y = -3472 + Math.floor(id / width) * 16;
      child.stdin.write(id + " " + x + " " + y + " 16\n");
      const line = await read.next();
      if (line.done) break;
      const result = JSON.parse(line.value);
      assert.deepEqual(
        [result.id, result.x, result.y, result.s],
        [id, x, y, 16],
      );
      for (const hit of result.hits) route ??= examine(hit);
    }
  } finally {
    child.stdin.end();
    await finished;
  }
}
const jobs = await Promise.allSettled(Array.from({ length: 4 }, mine));
for (const result of jobs)
  if (result.status === "rejected") throw result.reason;
assert(route, "No reachable level 1 shop/rip pair found in the search region");
const scenario = {
  world,
  planetHashKey,
  biomeBaseKey,
  spaceTypeKey,
  perlinLengthScale,
  points: route,
  homes: ["a"],
  reveals: ["a"],
  routes: [
    ["a", "shop"],
    ["shop", "far"],
  ],
};
writeFileSync(path, JSON.stringify(scenario, null, 2), {
  flag: "wx",
  mode: 0o600,
});
console.log("Found fresh route", world, next, "chunks");
