import { resourceToHex } from "@latticexyz/common";
import {
  encodeFunctionData,
  padHex,
  parseAbi,
  sliceHex,
  keccak256,
  type Address,
  type Hex,
} from "viem";
import { bsc } from "viem/chains";
import { chain } from "../BrowserWallet/session";
import { roundWorld, localSend } from "../BrowserWallet/tagai";
import { modPBigInt } from "@df/hashing";
import { buildContractCallArgs } from "@df/snarks";
import { encodeBlsProof } from "@df/snarks/bls";
import type { Chunk, Rectangle, WorldLocation, WorldCoords } from "@df/types";
import SnarkArgsHelper from "../Utils/SnarkArgsHelper";
import {
  SpiralPattern,
  SwissCheesePattern,
  TowardsCenterPattern,
} from "../Miner/MiningPatterns";
import { toPersistedChunk } from "../Miner/ChunkUtils";
import { openDB } from "idb";
import { gameFolderName } from "./GameSave";

const abi = parseAbi([
  "function getRecord(bytes32,bytes32[]) view returns(bytes,bytes32,bytes)",
  "function df__gameEnded() view returns(bool)",
  "function df__registerPlayer(string,address)",
  "function df__spawnPlayerBls(bytes,uint256[9]) returns(uint256)",
]);
export async function snapshot(
  player: Address,
  client = chain,
  world = roundWorld,
) {
  if ((await client.getChainId()) !== 31337) throw Error("本地测试链不匹配");
  const blockNumber = await client.getBlockNumber({ cacheTime: 0 });
  const multicallAddress = bsc.contracts.multicall3.address;
  const code = await client.getCode({ address: multicallAddress, blockNumber });
  if (
    !code ||
    keccak256(code) !==
      "0xd5c15df687b16f2ff992fc8d767b4216323184a2bbc6ee2f9c398c318e770891"
  )
    throw Error("Multicall3 校验失败");
  const row = (name: string, keys: Hex[] = []) =>
    ({
      address: world,
      abi,
      functionName: "getRecord",
      args: [resourceToHex({ type: "table", namespace: "df", name }), keys],
    }) as const;
  const [[config], [registered], [spawn], ended, [ticker], [pass]] =
    await client.multicall({
      blockNumber,
      multicallAddress,
      allowFailure: false,
      contracts: [
        row("SnarkConfig"),
        row("Player", [padHex(player)]),
        row("SpawnPlanet", [padHex(player)]),
        { address: world, abi, functionName: "df__gameEnded" },
        row("Ticker"),
        row("GamePassNFT"),
      ],
    });
  if (ended || !ticker.endsWith("00"))
    throw Error(ended ? "本局已经结束" : "游戏暂停中");
  if (
    registered.length !== 66 ||
    ticker.length !== 52 ||
    config.length !== 70 ||
    pass.length !== 42 ||
    !/^0x[0-9a-f]{64}$/i.test(spawn)
  )
    throw Error("本局配置不完整");
  const key = (i: number) => Number(BigInt(sliceHex(config, i, i + 8)));
  return {
    registered: BigInt(registered || "0") !== 0n,
    spawn: BigInt(spawn),
    locker: pass as Address,
    map: {
      planetHashKey: key(0),
      biomebaseKey: key(8),
      spaceTypeKey: key(16),
      perlinLengthScale: key(24),
      perlinMirrorX: false,
      perlinMirrorY: false,
      planetRarity: 16384,
      bls: true,
      useMockHash: false,
    },
  };
}

export async function write(
  dir: FileSystemDirectoryHandle,
  name: string,
  data: unknown,
  append = false,
) {
  const file = await dir.getFileHandle(name, { create: true });
  const stream = await file.createWritable({ keepExistingData: append });
  try {
    if (append) await stream.seek((await file.getFile()).size);
    await stream.write(JSON.stringify(data) + (append ? "\n" : ""));
    await stream.close();
  } catch (e) {
    await stream.abort().catch(() => {});
    throw e;
  }
}
async function read(dir: FileSystemDirectoryHandle, name: string) {
  try {
    return JSON.parse(
      await (await (await dir.getFileHandle(name)).getFile()).text(),
    );
  } catch (e) {
    if (e instanceof DOMException && e.name === "NotFoundError") return;
    throw e;
  }
}
export async function folder(player: Address, pick: boolean) {
  const game = { chainId: 31337, world: roundWorld.toLowerCase() };
  const root = pick
    ? await (window as any).showDirectoryPicker({ mode: "readwrite" })
    : undefined;
  const db = await openDB("df-browser-games", 1, {
    upgrade: (d) => {
      d.createObjectStore("parents");
    },
  });
  const parent = root ?? (await db.get("parents", player.toLowerCase()));
  if (
    !parent ||
    (await parent.queryPermission({ mode: "readwrite" })) !== "granted"
  )
    return;
  const base = await parent.getDirectoryHandle(gameFolderName(game), {
    create: true,
  });
  const dir: FileSystemDirectoryHandle = await base.getDirectoryHandle(
    player.toLowerCase(),
    { create: true },
  );
  const old = await read(dir, "game.json"),
    agent = await read(dir, "agent.json");
  if (
    (old &&
      (old.chainId !== game.chainId ||
        old.world.toLowerCase() !== game.world)) ||
    (agent && agent.address.toLowerCase() !== player.toLowerCase())
  )
    throw Error("存档不属于当前账号或 World");
  if (!old) await write(dir, "game.json", game);
  if (!agent) await write(dir, "agent.json", { address: player });
  await db.put("parents", parent, player.toLowerCase());
  const round = await snapshot(player);
  const homes: WorldLocation[] = (await read(dir, "homeLocations.json")) ?? [];
  const candidate: WorldLocation | undefined = await read(
    dir,
    "candidate.json",
  );
  if (round.spawn) {
    const home = [...homes, candidate].find(
      (h) => h && BigInt("0x" + h.hash) === round.spawn,
    );
    if (!home) throw Error("本局已出生，请选择原存档所在的父目录。");
    if (!homes.includes(home)) await write(dir, "homeLocations.json", [home]);
    return { round, dir, home };
  }
  return { round, dir, candidate };
}
export type GameFolder = NonNullable<Awaited<ReturnType<typeof folder>>>;
export async function spawnAt(
  player: Address,
  dir: FileSystemDirectoryHandle,
  home: WorldLocation,
  status: (message: string) => void,
) {
  const { registered, spawn, map } = await snapshot(player);
  if (spawn) throw Error("本局已有出生记录，请重新进入");
  await write(dir, "candidate.json", home);
  if (!registered) {
    status("正在注册玩家");
    await localSend(
      roundWorld,
      encodeFunctionData({
        abi,
        functionName: "df__registerPlayer",
        args: ["df" + player.slice(2, 14), player],
      }),
    );
  }
  status("浏览器正在生成出生证明");
  const { x, y } = home.coords;
  const args = {
    PLANETHASH_KEY: String(map.planetHashKey),
    SPACETYPE_KEY: String(map.spaceTypeKey),
    SCALE: String(map.perlinLengthScale),
    xMirror: "0",
    yMirror: "0",
    x: modPBigInt(x, true).toString(),
    y: modPBigInt(y, true).toString(),
    r: String(Math.floor(Math.hypot(x, y)) + 1),
    targetDistFromOriginSquare: String(x * x + y * y),
  };
  const base = "/zk/bls12-381/init.";
  const { proof, publicSignals } = await SnarkArgsHelper.proveCircuit(
    args,
    base + "wasm",
    base + "zkey",
    true,
  );
  if (
    BigInt(publicSignals[0]) !== BigInt("0x" + home.hash) ||
    publicSignals.length !== 9
  )
    throw Error("出生证明与本局地图不匹配");
  const encoded = encodeBlsProof(buildContractCallArgs(proof, publicSignals));
  status("正在确认出生交易");
  await localSend(
    roundWorld,
    encodeFunctionData({
      abi,
      functionName: "df__spawnPlayerBls",
      args: [
        encoded,
        publicSignals.map(BigInt) as [
          bigint,
          bigint,
          bigint,
          bigint,
          bigint,
          bigint,
          bigint,
          bigint,
          bigint,
        ],
      ],
    }),
  );
  if ((await snapshot(player)).spawn !== BigInt(publicSignals[0]))
    throw Error("未确认出生记录");
  await write(dir, "homeLocations.json", [home]);
}

type ExplorationBounds = {
  innerRadius: () => number;
  outerRadius: number;
  hasChunk: (chunk: Rectangle) => boolean;
};

export function isExplorableChunk(
  chunk: Rectangle,
  inner: number,
  outer: number,
) {
  const {
    bottomLeft: { x, y },
    sideLength,
  } = chunk;
  const right = x + sideLength - 1,
    top = y + sideLength - 1;
  const nearX = Math.max(0, x, -right),
    nearY = Math.max(0, y, -top);
  const farX = Math.max(Math.abs(x), Math.abs(right));
  const farY = Math.max(Math.abs(y), Math.abs(top));
  return (
    nearX ** 2 + nearY ** 2 >= inner ** 2 && farX ** 2 + farY ** 2 <= outer ** 2
  );
}

export function explore(
  game: GameFolder,
  center: WorldCoords,
  cores: number,
  pattern: string,
  progress: (
    n: number,
    area: Chunk["chunkFootprint"],
    home?: WorldLocation,
  ) => void,
  fail: (error: unknown) => void,
  bounds?: ExplorationBounds,
) {
  const Pattern =
    pattern === "稀疏探索"
      ? SwissCheesePattern
      : pattern === "向中心探索"
        ? TowardsCenterPattern
        : SpiralPattern;
  const route = new Pattern(center, 32);
  let next = route.fromChunk,
    stopped = false,
    count = 0;
  const workers: Worker[] = [];
  const progressKey = [
    "df.explore",
    roundWorld,
    game.dir.name,
    pattern,
    center.x,
    center.y,
  ].join(":");
  const last = bounds ? undefined : localStorage.getItem(progressKey);
  if (last) next = JSON.parse(last);
  if (bounds && pattern === "宇宙中心") {
    // Entire square rings inside the exclusion zone can be skipped at the origin.
    const ring = Math.max(
      0,
      Math.floor(bounds.innerRadius() / Math.SQRT2 / 32) - 1,
    );
    if (ring > 0)
      next = {
        bottomLeft: { x: (1 - ring) * 32, y: ring * 32 },
        sideLength: 32,
      };
  }
  let issued = 0,
    completed = 0;
  const finished = new Map<number, typeof next>();
  const stop = () => {
    stopped = true;
    workers.forEach((w) => w.terminate());
  };
  let writing = Promise.resolve();
  const issue = async (worker: Worker) => {
    let skipped = 0;
    while (bounds && !stopped) {
      const { x, y } = next.bottomLeft;
      if (
        Math.max(Math.abs(x - center.x), Math.abs(y - center.y)) >
        bounds.outerRadius +
          Math.max(Math.abs(center.x), Math.abs(center.y)) +
          next.sideLength
      )
        return;
      if (
        isExplorableChunk(next, bounds.innerRadius(), bounds.outerRadius) &&
        !bounds.hasChunk(next)
      )
        break;
      next = route.nextChunk(next);
      if (++skipped % 256 === 0)
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    if (stopped) return;
    worker.postMessage(
      JSON.stringify({
        ...game.round.map,
        chunkFootprint: next,
        workerIndex: 0,
        totalWorkers: 1,
        jobId: issued++,
      }),
    );
    next = route.nextChunk(next);
  };
  for (let i = 0; i < cores; i++) {
    const worker = new Worker(
      new URL("../Miner/miner.worker.ts", import.meta.url),
      { type: "module" },
    );
    workers.push(worker);
    worker.onerror = (e) => {
      stop();
      fail(Error(e.message || "探索线程启动失败"));
    };
    worker.onmessage = (e) => {
      const [chunk, jobId] = JSON.parse(e.data) as [Chunk, number];
      writing = writing
        .then(async () => {
          if (stopped) return;
          await navigator.locks.request(
            "df-map:" + roundWorld + game.dir.name,
            async () => {
              if (!stopped)
                await write(
                  game.dir,
                  "knownBoard.ndjson",
                  toPersistedChunk(chunk),
                  true,
                );
            },
          );
          if (stopped) return;
          if (!bounds) {
            finished.set(jobId, chunk.chunkFootprint);
            while (finished.has(completed)) {
              localStorage.setItem(
                progressKey,
                JSON.stringify(route.nextChunk(finished.get(completed)!)),
              );
              finished.delete(completed++);
            }
          }
          count += 1024;
          const home = game.home
            ? undefined
            : chunk.planetLocations.find((p) => {
                const radius = Math.hypot(p.coords.x, p.coords.y);
                return (
                  radius > 75000 &&
                  radius < 87500 &&
                  (BigInt("0x" + p.hash) & 0xffffffn) >= 4194292n
                );
              });
          if (home) {
            stop();
            await write(game.dir, "candidate.json", home);
          }
          progress(count, chunk.chunkFootprint, home);
          if (!stopped) schedule(worker);
        })
        .catch((e) => {
          stop();
          fail(e);
        });
    };
    schedule(worker);
  }
  function schedule(worker: Worker) {
    void issue(worker).catch((error) => {
      if (stopped) return;
      stop();
      fail(error);
    });
  }
  return stop;
}
