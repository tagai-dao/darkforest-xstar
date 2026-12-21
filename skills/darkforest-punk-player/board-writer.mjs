import { randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { open, rename, stat, unlink } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";

export const boardName = "knownBoard.ndjson";
const minSide = 16;
const maxSide = 16384;

const origin = (coordinate, side) => Math.floor(coordinate / side) * side;
const key = (x, y) => `${x},${y}`;
const quadrant = (x, y, left, bottom, half) =>
  Number(x >= left + half) + 2 * Number(y >= bottom + half);

function validate(chunk) {
  const { x, y, s, l, p } = chunk ?? {};
  if (
    !Number.isSafeInteger(x) ||
    !Number.isSafeInteger(y) ||
    !Number.isSafeInteger(s) ||
    s < minSide ||
    s > maxSide ||
    s & (s - 1) ||
    x % s ||
    y % s ||
    !Number.isSafeInteger(x + s) ||
    !Number.isSafeInteger(y + s) ||
    !Number.isFinite(p) ||
    !Array.isArray(l)
  ) {
    throw new Error("invalid chunk");
  }
  for (const planet of l) {
    if (
      !Number.isSafeInteger(planet?.x) ||
      !Number.isSafeInteger(planet?.y) ||
      planet.x < x ||
      planet.x >= x + s ||
      planet.y < y ||
      planet.y >= y + s ||
      typeof planet.h !== "string" ||
      !/^[0-9a-f]{64}$/i.test(planet.h) ||
      !Number.isFinite(planet.p) ||
      !Number.isFinite(planet.b)
    ) {
      throw new Error("invalid planet inside chunk");
    }
  }
  return { x, y, s, l, p };
}

function unionPlanets(first, second) {
  if (second.length === 0) return first;
  const planets = new Map(
    first.map((planet) => [planet.h.toLowerCase(), planet]),
  );
  for (const planet of second) {
    const hash = planet.h.toLowerCase();
    const existing = planets.get(hash);
    if (existing && (existing.x !== planet.x || existing.y !== planet.y)) {
      throw new Error(`conflicting locations for planet ${planet.h}`);
    }
    planets.set(hash, existing ?? planet);
  }
  return [...planets.values()];
}

function* leaves(node) {
  if (!node) return;
  if (node.chunk) {
    yield node.chunk;
    return;
  }
  for (const child of node.children) yield* leaves(child);
}

function insert(node, chunk, x, y, side) {
  if (node?.chunk) {
    return {
      chunk: { ...node.chunk, l: unionPlanets(node.chunk.l, chunk.l) },
      count: 1,
    };
  }
  if (side === chunk.s) {
    const previous = [];
    for (const leaf of leaves(node)) {
      for (const planet of leaf.l) previous.push(planet);
    }
    return {
      chunk: { ...chunk, l: unionPlanets(chunk.l, previous) },
      count: 1,
    };
  }
  const children = node?.children ?? [
    undefined,
    undefined,
    undefined,
    undefined,
  ];
  const half = side / 2;
  const index = quadrant(chunk.x, chunk.y, x, y, half);
  children[index] = insert(
    children[index],
    chunk,
    x + (index % 2) * half,
    y + (index >= 2 ? half : 0),
    half,
  );
  if (!children.every((child) => child?.chunk)) {
    return {
      children,
      count: children.reduce((sum, child) => sum + (child?.count ?? 0), 0),
    };
  }
  const siblings = children.map((child) => child.chunk);
  return {
    count: 1,
    chunk: {
      x,
      y,
      s: side,
      l: siblings.flatMap((sibling) => sibling.l),
      p:
        Math.floor(
          siblings.reduce((sum, sibling) => sum + sibling.p / 4, 0) * 1000,
        ) / 1000,
    },
  };
}

function indexBoard() {
  const roots = new Map();
  let size = 0;
  return {
    has(x, y, side = minSide) {
      let x0 = origin(x, maxSide);
      let y0 = origin(y, maxSide);
      let node = roots.get(key(x0, y0));
      for (let size = maxSide; node && size >= side; size /= 2) {
        if (node.chunk) return true;
        const half = size / 2;
        const index = quadrant(x, y, x0, y0, half);
        x0 += (index % 2) * half;
        y0 += index >= 2 ? half : 0;
        node = node.children[index];
      }
      return false;
    },
    add(chunk) {
      const x = origin(chunk.x, maxSide);
      const y = origin(chunk.y, maxSide);
      const id = key(x, y);
      const previous = roots.get(id);
      const next = insert(previous, chunk, x, y, maxSide);
      size += next.count - (previous?.count ?? 0);
      roots.set(id, next);
    },
    get size() {
      return size;
    },
    *chunks() {
      for (const node of roots.values()) yield* leaves(node);
    },
  };
}

async function stamp(file) {
  try {
    return await stat(file, { bigint: true });
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return undefined;
  }
}

function unchanged(before, after) {
  return (
    before?.dev === after?.dev &&
    before?.ino === after?.ino &&
    before?.size === after?.size &&
    before?.mtimeNs === after?.mtimeNs &&
    before?.ctimeNs === after?.ctimeNs
  );
}

export async function openBoardWriter(wallet, report = console.log) {
  const file = join(wallet, boardName);
  const lockPath = `${file}.lock`;
  let lock;
  try {
    lock = await open(lockPath, "wx");
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    throw new Error(
      `Map writer already locked: ${lockPath}. Stop the other writer first.`,
    );
  }

  async function release() {
    try {
      await lock.close();
    } finally {
      await unlink(lockPath);
    }
  }

  const board = indexBoard();
  const pending = [];
  let expected;
  let needsNewline = false;
  let lines = 0;
  let queue = Promise.resolve();
  let closing;

  async function checkFile() {
    if (!unchanged(expected, await stamp(file))) {
      throw new Error(`Map changed outside this writer: ${file}`);
    }
  }

  async function appendBatch(batch) {
    if (batch.length === 0) return;
    await checkFile();
    const handle = await open(file, expected ? "a" : "ax");
    try {
      if (
        expected &&
        !unchanged(expected, await handle.stat({ bigint: true }))
      ) {
        throw new Error(`Map changed before append: ${file}`);
      }
      await handle.writeFile((needsNewline ? "\n" : "") + batch.join(""));
      expected = await handle.stat({ bigint: true });
    } finally {
      await handle.close();
    }
    needsNewline = false;
    lines += batch.length;
  }

  const flushPending = () => appendBatch(pending.splice(0));

  async function compactPending() {
    const batch = pending.splice(0);
    // Worker results arriving during the write are queued for the next checkpoint.
    const chunks =
      board.size < lines + batch.length ? [...board.chunks()] : undefined;
    await appendBatch(batch);
    if (!chunks) return;
    await checkFile();
    const temporary = `${file}.compact-${randomUUID()}.tmp`;
    let count = 0;
    const revision = randomUUID();
    function* snapshot() {
      for (const chunk of chunks) {
        const row = count++ === 0 ? { revision, ...chunk } : chunk;
        yield `${JSON.stringify(row)}\n`;
      }
    }
    let handle;
    try {
      handle = await open(temporary, "wx", Number(expected.mode) & 0o777);
      await pipeline(
        snapshot(),
        createWriteStream(temporary, { fd: handle.fd, autoClose: false }),
      );
      const bytes = (await handle.stat({ bigint: true })).size;
      if (bytes >= expected.size) return;
      await handle.sync();
      await handle.close();
      handle = undefined;
      await checkFile();
      const before = expected.size;
      await rename(temporary, file);
      expected = await stamp(file);
      needsNewline = false;
      report(
        `compacted ${lines} -> ${count} chunks, ${before} -> ${bytes} bytes`,
      );
      lines = count;
    } finally {
      try {
        await handle?.close();
      } finally {
        await unlink(temporary).catch((error) => {
          if (error.code !== "ENOENT") throw error;
        });
      }
    }
  }

  try {
    await lock.writeFile(`${process.pid}\n`);
    expected = await stamp(file);
    if (expected?.size > 0n) {
      const source = createReadStream(file);
      const input = createInterface({ input: source, crlfDelay: Infinity });
      try {
        let lineNumber = 0;
        for await (const line of input) {
          lineNumber += 1;
          if (line.trim() === "") continue;
          try {
            board.add(validate(JSON.parse(line)));
            lines += 1;
          } catch (error) {
            throw new Error(`${file}:${lineNumber}: ${error.message}`, {
              cause: error,
            });
          }
        }
      } finally {
        input.close();
        source.destroy();
      }
      const handle = await open(file, "r");
      try {
        const end = Buffer.alloc(1);
        await handle.read(end, 0, 1, Number(expected.size - 1n));
        needsNewline = end[0] !== 10;
      } finally {
        await handle.close();
      }
      await checkFile();
    }
  } catch (error) {
    await release();
    throw error;
  }

  function schedule(operation) {
    if (closing) throw new Error("Map writer is closing");
    queue = queue.then(operation);
    return queue;
  }

  return {
    has: board.has,
    add(value) {
      if (closing) throw new Error("Map writer is closing");
      const chunk = validate(value);
      board.add(chunk);
      pending.push(`${JSON.stringify(chunk)}\n`);
    },
    flush: () => schedule(flushPending),
    compact: () => schedule(compactPending),
    close() {
      closing ??= queue.then(compactPending).finally(release);
      return closing;
    },
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [wallet] = process.argv.slice(2);
  if (!wallet || process.argv.length !== 3) {
    throw new Error("Usage: node board-writer.mjs <wallet-directory>");
  }
  const writer = await openBoardWriter(wallet);
  await writer.close();
}
