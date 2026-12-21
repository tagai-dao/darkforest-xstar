import { spawn, execFile } from "node:child_process";
import { createInterface } from "node:readline";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { SpiralPattern, TowardsCenterPattern } from "../../src/Backend/Miner/MiningPatterns.ts";
import { perlin } from "../../src/Shared/hashing/index.ts";

const walletDir = process.argv[2];
const cores = Number(process.argv[3] ?? 8);
const innerRadius = Number(process.argv[4] ?? 75000);
const centerX = process.argv[5] === undefined ? undefined : Number(process.argv[5]);
const centerY = process.argv[6] === undefined ? undefined : Number(process.argv[6]);
const MERGE_EVERY = 10_000;
const execFileAsync = promisify(execFile);
if (!walletDir || !Number.isInteger(cores) || cores < 1 || cores > 16) {
  throw new Error("Usage: tsx scripts/fast-mine/run.ts <wallet-dir> [cores 1..16] [inner-radius]");
}
const center = centerX !== undefined && centerY !== undefined
  ? { x: centerX, y: centerY }
  : JSON.parse(readFileSync(path.join(walletDir, "homeLocations.json"), "utf8"))[0].coords;
if (!Number.isInteger(center.x) || !Number.isInteger(center.y)) throw new Error("Invalid mining center");
const log = path.join(walletDir, "knownBoard.ndjson");
const bin = "/private/tmp/df-fast-mine-31337/hash-worker";
const constants = "/private/tmp/df-fast-mine-31337/mimc-constants.txt";
if (!existsSync(bin) || !existsSync(constants)) throw new Error("Build and verify the native hasher first");

const space = { key: 1730, scale: 8192, mirrorX: false, mirrorY: false, floor: true };
const biome = { ...space, key: 1731 };
const board = new Set<string>();
for (const line of readFileSync(log, "utf8").split("\n")) {
  if (!line) continue;
  const chunk = JSON.parse(line);
  for (let x = chunk.x; x < chunk.x + chunk.s; x += 16)
    for (let y = chunk.y; y < chunk.y + chunk.s; y += 16) board.add(`${x},${y}`);
}

const pattern = process.argv[7] === "center"
  ? new TowardsCenterPattern(center, 16)
  : new SpiralPattern(center, 16);
let footprint = pattern.fromChunk;
let id = 0;
let mined = 0;
let active = 0;
let stopping = false;
let merging = false;
let compacting = false;
let sinceMerge = 0;
let buffer: string[] = [];
const workers: ReturnType<typeof spawn>[] = [];
function flush() {
  if (buffer.length) appendFileSync(log, buffer.splice(0).join(""));
}
const timer = setInterval(flush, 500);
function nextSquare() {
  while (!stopping && !merging) {
    const current = footprint;
    footprint = pattern.nextChunk(current);
    const x = current.bottomLeft.x;
    const y = current.bottomLeft.y;
    if (board.has(`${x},${y}`)) continue;
    const nearest = Math.max(0, Math.abs(x + 8) - 8) ** 2 + Math.max(0, Math.abs(y + 8) - 8) ** 2;
    if (nearest < innerRadius ** 2 || nearest >= 100000 ** 2) continue;
    board.add(`${x},${y}`);
    return { id: id++, x, y };
  }
  return null;
}
function assign(worker: ReturnType<typeof spawn>) {
  const job = nextSquare();
  if (!job) return;
  active++;
  worker.stdin.write(`${job.id} ${job.x} ${job.y} 16\n`);
}
function finish() {
  if (!stopping || active !== 0 || compacting) return;
  clearInterval(timer);
  flush();
  for (const worker of workers) worker.stdin.end();
  console.log(JSON.stringify({ status: "stopped", mined, walletDir }));
}
async function compactIfReady() {
  if (!merging || active !== 0 || compacting) return;
  compacting = true;
  flush();
  try {
    const { stdout } = await execFileAsync(process.execPath, [
      path.join(import.meta.dirname, "merge-board.mjs"), log,
    ], { maxBuffer: 1024 * 1024 });
    console.log(JSON.stringify({ status: "merged", result: JSON.parse(stdout.trim().split("\n").at(-1)!) }));
    sinceMerge = 0;
    merging = false;
  } catch (error) {
    console.error("map merge failed", error);
    stopping = true;
    process.exitCode = 1;
  } finally {
    compacting = false;
    if (stopping) finish();
    else for (const worker of workers) assign(worker);
  }
}
process.on("SIGINT", () => { stopping = true; finish(); });
process.on("SIGTERM", () => { stopping = true; finish(); });
for (let i = 0; i < cores; i++) {
  const worker = spawn(bin, [constants], { stdio: ["pipe", "pipe", "inherit"] });
  workers.push(worker);
  createInterface({ input: worker.stdout }).on("line", (line) => {
    const chunk = JSON.parse(line);
    const hits = chunk.hits.map(([x, y, h]: [number, number, string]) => ({
      x, y, h, p: perlin({ x, y }, space), b: perlin({ x, y }, biome),
    }));
    buffer.push(JSON.stringify({
      x: chunk.x, y: chunk.y, s: 16, l: hits,
      p: perlin({ x: chunk.x + 8, y: chunk.y + 8 }, { ...space, floor: false }),
    }) + "\n");
    mined++;
    sinceMerge++;
    if (sinceMerge >= MERGE_EVERY) merging = true;
    active--;
    if (buffer.length >= 32) flush();
    if (mined % 100 === 0) console.log(JSON.stringify({ status: "mining", mined, last: [chunk.x, chunk.y] }));
    assign(worker);
    void compactIfReady();
    finish();
  });
  worker.on("error", (error) => { console.error(error); stopping = true; finish(); });
  assign(worker);
}
