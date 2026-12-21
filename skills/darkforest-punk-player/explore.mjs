import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { setImmediate } from "node:timers/promises";
import { parseArgs } from "node:util";
import { isMainThread, parentPort, Worker } from "node:worker_threads";

import {
  SpiralPattern,
  SwissCheesePattern,
  TowardsCenterPattern,
  TowardsCenterPatternV2,
} from "../../packages/client/src/Backend/Miner/MiningPatterns.ts";
import { MIN_CHUNK_SIZE as side } from "../../packages/client/src/Frontend/Utils/constants.ts";
import {
  mimcHash,
  planetField,
  perlin,
} from "../../packages/client/src/Shared/hashing/index.ts";
import { openBoardWriter } from "./board-writer.mjs";

import { roundMap } from "./round-map.mjs";

const worldRadius = 100000;

function workerLoop() {
  const cutoff = planetField(roundMap.bls).divide(16384);
  const hash = mimcHash(roundMap.planetHashKey, roundMap.bls);
  const space = {
    key: roundMap.spaceTypeKey,
    bls: roundMap.bls,
    scale: roundMap.perlinLengthScale,
    mirrorX: false,
    mirrorY: false,
    floor: true,
  };
  const biome = { ...space, key: roundMap.biomeBaseKey };
  parentPort.on("message", ({ x, y, s }) => {
    const planets = [];
    for (let px = x; px < x + s; px += 1) {
      for (let py = y; py < y + s; py += 1) {
        const value = hash(px, py);
        if (value.lesser(cutoff)) {
          const coords = { x: px, y: py };
          planets.push({
            ...coords,
            h: value.toString(16).padStart(64, "0"),
            p: perlin(coords, space),
            b: perlin(coords, biome),
          });
        }
      }
    }
    parentPort.postMessage({
      x,
      y,
      s,
      l: planets,
      p: perlin({ x: x + s / 2, y: y + s / 2 }, { ...space, floor: false }),
    });
  });
}

async function explore() {
  const { values } = parseArgs({
    options: {
      wallet: { type: "string" },
      "inner-radius": { type: "string" },
      pattern: { type: "string", default: "spiral" },
      cores: { type: "string", default: "1" },
      chunks: { type: "string", default: "0" },
      minutes: { type: "string", default: "0" },
      center: { type: "string" },
    },
  });
  if (!values.wallet || !values["inner-radius"]?.trim()) {
    throw new Error(
      "Usage: node explore.mjs --wallet <wallet-directory> --inner-radius <live-radius> [--pattern spiral|swiss|center|center2] [--cores n] [--chunks n] [--minutes n] [--center x,y]",
    );
  }
  const wallet = resolve(values.wallet);
  const innerRadius = Number(values["inner-radius"]);
  const cores = Number(values.cores);
  const chunkLimit = Number(values.chunks);
  const minutes = Number(values.minutes);
  if (
    !Number.isFinite(innerRadius) ||
    innerRadius < 0 ||
    innerRadius >= worldRadius ||
    !Number.isSafeInteger(cores) ||
    cores < 1 ||
    cores > 32 ||
    !Number.isSafeInteger(chunkLimit) ||
    chunkLimit < 0 ||
    !Number.isFinite(minutes) ||
    minutes < 0
  )
    throw new Error("Invalid radius, core count, chunk limit or duration");

  const game = JSON.parse(await readFile(resolve(wallet, "game.json"), "utf8"));
  if (
    game.chainId !== roundMap.chainId ||
    game.world?.toLowerCase() !== roundMap.world
  )
    throw new Error(
      "Save belongs to another World. Use this round's wallet folder.",
    );
  const homes = JSON.parse(
    await readFile(resolve(wallet, "homeLocations.json"), "utf8"),
  );
  if (!homes[0]?.coords) throw new Error("The wallet has no saved home");
  const home = homes[0];
  const { x, y } = home.coords;
  if (
    !Number.isSafeInteger(x) ||
    !Number.isSafeInteger(y) ||
    mimcHash(roundMap.planetHashKey, roundMap.bls)(x, y)
      .toString(16)
      .padStart(64, "0") !== home.hash?.toLowerCase().replace(/^0x/, "")
  )
    throw new Error("Saved home does not match this round's map");
  if (values.center !== undefined && !/^-?\d+,-?\d+$/.test(values.center)) {
    throw new Error("Use --center=x,y with integer coordinates");
  }
  const center =
    values.center === undefined
      ? homes[0].coords
      : (() => {
          const [x, y] = values.center.split(",").map(Number);
          return { x, y };
        })();
  const centerRadius = Math.hypot(center.x, center.y);
  if (
    !Number.isSafeInteger(center.x) ||
    !Number.isSafeInteger(center.y) ||
    centerRadius < innerRadius ||
    centerRadius >= worldRadius
  ) {
    throw new Error(
      "The exploration center must be between the inner circle and the world edge",
    );
  }

  const patterns = new Map([
    ["spiral", SpiralPattern],
    ["swiss", SwissCheesePattern],
    ["center", TowardsCenterPattern],
    ["center2", TowardsCenterPatternV2],
  ]);
  const Pattern = patterns.get(values.pattern);
  if (!Pattern) throw new Error("Unknown exploration pattern");
  const pattern = new Pattern(center, side);
  let writer;
  const workers = [];
  const running = new Set();
  let footprint = pattern.fromChunk;
  let completed = 0;
  let dispatched = 0;
  let pending = 0;
  let examined = 0;
  let stopping = false;
  let failure;
  let timer;
  const stopAt = minutes ? Date.now() + minutes * 60_000 : Infinity;

  function stop() {
    stopping = true;
  }
  function fail(error) {
    failure ??= error;
    stop();
  }
  function checkpoint(compact) {
    if (!compact && pending === 0) return;
    pending = 0;
    const operation = compact ? writer.compact() : writer.flush();
    operation.then(
      () => console.log(`saved ${completed} explored chunks`),
      fail,
    );
  }

  async function nextSquare() {
    while (
      !stopping &&
      Date.now() < stopAt &&
      (!chunkLimit || dispatched < chunkLimit)
    ) {
      const current = footprint;
      footprint = pattern.nextChunk(current);
      const { x, y } = current.bottomLeft;
      const dx = Math.max(x, -x - side, 0);
      const dy = Math.max(y, -y - side, 0);
      const nearest = dx * dx + dy * dy;
      const key = `${x},${y}`;
      if (
        nearest >= innerRadius ** 2 &&
        nearest < worldRadius ** 2 &&
        !running.has(key) &&
        !writer.has(x, y, side)
      ) {
        running.add(key);
        dispatched += 1;
        return { x, y, s: side, key };
      }
      // Yield when skipping a large explored area so timers and signals stay responsive.
      if (++examined % 8192 === 0) await setImmediate();
    }
  }

  async function runWorker(worker) {
    const ended = new AbortController();
    const onExit = (code) =>
      ended.abort(new Error(`Exploration worker exited early (${code})`));
    worker.once("exit", onExit);
    try {
      for (let square; (square = await nextSquare()); ) {
        const response = once(worker, "message", { signal: ended.signal });
        worker.postMessage(square);
        const [chunk] = await response;
        running.delete(square.key);
        writer.add(chunk);
        completed += 1;
        if (++pending >= 32) checkpoint(false);
      }
    } catch (error) {
      fail(ended.signal.reason ?? error);
    } finally {
      worker.off("exit", onExit);
    }
  }

  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  try {
    writer = await openBoardWriter(wallet);
    await writer.compact();
    let lastCompact = Date.now();
    timer = setInterval(() => {
      const compact = Date.now() - lastCompact >= 30_000;
      if (compact) lastCompact = Date.now();
      if (!failure) checkpoint(compact);
    }, 500);
    if (!stopping) {
      for (let i = 0; i < cores; i += 1) {
        const worker = new Worker(new URL(import.meta.url));
        worker.on("error", fail);
        workers.push(worker);
      }
      await Promise.all(workers.map(runWorker));
    }
  } finally {
    clearInterval(timer);
    try {
      await Promise.all(workers.map((worker) => worker.terminate()));
    } finally {
      try {
        await writer?.close();
      } finally {
        process.off("SIGINT", stop);
        process.off("SIGTERM", stop);
      }
    }
  }
  if (failure) throw failure;
  console.log(`done ${completed} explored chunks -> ${wallet}`);
}

if (isMainThread) await explore();
else workerLoop();
