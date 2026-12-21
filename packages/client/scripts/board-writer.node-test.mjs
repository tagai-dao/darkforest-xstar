import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  boardName,
  openBoardWriter,
} from "../../../skills/darkforest-punk-player/board-writer.mjs";

const planet = (x, y, id) => ({
  x,
  y,
  h: id.toString(16).padStart(64, "0"),
  p: 1,
  b: 2,
});
const chunk = (x, y, l = [], s = 16) => ({ x, y, s, l, p: 13 });
const log = (rows) => rows.map((row) => JSON.stringify(row) + "\n").join("");

async function wallet(t) {
  const directory = await mkdtemp(join(tmpdir(), "darkforest-board-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return { directory, path: join(directory, boardName) };
}

test("compacts a legacy log at startup and preserves overlapping planet records", async (t) => {
  const { directory, path } = await wallet(t);
  const a = planet(-31, -30, 1);
  const b = planet(-15, -14, 2);
  const previous = log([
    chunk(-32, -32, [a]),
    chunk(-32, -32, [], 32),
    chunk(-16, -16, [b]),
  ]);
  await writeFile(path, previous);
  const writer = await openBoardWriter(directory);
  await writer.compact();
  assert.equal(writer.has(-16, -32), true);
  assert.equal(writer.has(0, -32), false);
  await writer.close();
  const repaired = await readFile(path, "utf8");
  assert.ok(repaired.length < previous.length);
  const { revision, ...folded } = JSON.parse(repaired);
  assert.match(revision, /^[0-9a-f-]{36}$/);
  assert.deepEqual(folded, chunk(-32, -32, [a, b], 32));
});

test("serializes appends and checkpoints, then folds new sibling groups on close", async (t) => {
  const { directory, path } = await wallet(t);
  const writer = await openBoardWriter(directory);
  const first = [chunk(0, 0), chunk(16, 0), chunk(0, 16), chunk(16, 16)];
  for (const row of first) writer.add(row);
  await writer.flush();
  assert.equal((await readFile(path, "utf8")).trim().split("\n").length, 4);
  const checkpoint = writer.compact();
  await new Promise((resolve) => setImmediate(resolve));
  const discovered = planet(33, 1, 3);
  writer.add(chunk(32, 0, [discovered]));
  await checkpoint;
  await writer.close();
  const rows = (await readFile(path, "utf8"))
    .trim()
    .split("\n")
    .map(JSON.parse);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].s, 32);
  assert.deepEqual(rows[1].l, [discovered]);
  assert.equal(rows[1].x, 32);
});

test("protects the original file when a writer is active or the log is invalid", async (t) => {
  const { directory, path } = await wallet(t);
  const writer = await openBoardWriter(directory);
  await assert.rejects(openBoardWriter(directory), /already locked/);
  await writer.close();
  const broken = log([chunk(0, 0), chunk(16, 0)]) + '{"x":';
  await writeFile(path, broken);
  await assert.rejects(openBoardWriter(directory), /knownBoard\.ndjson:3/);
  assert.equal(await readFile(path, "utf8"), broken);
});
