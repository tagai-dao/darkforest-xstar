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
import { roundWorld } from "../BrowserWallet/tagai";
import type { SpawnSigner } from "../BrowserWallet/spawnSigner";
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
import {
  gameFolderName,
  legacyGameFolderName,
  legacyWalletFolderName,
  walletFolderName,
  walletFolderSlug,
} from "./GameSave";
import {
  areaExploration,
  explorationChunkSize,
  spiralInArea,
} from "./ExplorationArea";
import type { MapBounds } from "./SharedMap";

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
  if ((await client.getChainId()) !== chain.chain.id)
    throw Error("游戏链不匹配");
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
type WritableDirectory = FileSystemDirectoryHandle & {
  queryPermission(options: { mode: "readwrite" }): Promise<PermissionState>;
  requestPermission?(options: { mode: "readwrite" }): Promise<PermissionState>;
};
type DirectoryPicker = (options: {
  mode: "readwrite";
  startIn?: FileSystemDirectoryHandle;
}) => Promise<WritableDirectory>;

export type RoundDirectory = {
  directory?: WritableDirectory;
  previousRoot?: WritableDirectory;
};

const permission = { mode: "readwrite" } as const;

function roundDirectories() {
  return openDB("df-browser-games", 1, {
    upgrade(db) {
      db.createObjectStore("parents");
    },
  });
}

function saveLocation(player: Address) {
  const game = { chainId: chain.chain.id, world: roundWorld.toLowerCase() };
  return {
    game,
    key: walletFolderName({ game, wallet: player }),
    legacyKey: legacyWalletFolderName({ game, wallet: player }),
  };
}

async function openSavedWalletDirectory(
  root: FileSystemDirectoryHandle,
  game: { chainId: number; world: string },
  player: Address,
) {
  const attempts = [
    [gameFolderName(game), walletFolderSlug(player)],
    [legacyGameFolderName(game), player.toLowerCase()],
  ] as const;
  for (const [worldName, walletName] of attempts) {
    try {
      const world = await root.getDirectoryHandle(worldName);
      return (await world.getDirectoryHandle(walletName)) as WritableDirectory;
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "NotFoundError"))
        throw error;
    }
  }
  return undefined;
}

async function readBinding(dir: FileSystemDirectoryHandle, player: Address) {
  const game = await read(dir, "game.json");
  const agent = await read(dir, "agent.json");
  if (
    (game &&
      (game.chainId !== chain.chain.id ||
        game.world?.toLowerCase() !== roundWorld.toLowerCase())) ||
    (agent && agent.address?.toLowerCase() !== player.toLowerCase())
  )
    throw Error("存档不属于当前账号或 World");
  return { game, agent };
}

export async function savedRoundDirectory(
  player: Address,
): Promise<RoundDirectory> {
  const { game, key, legacyKey } = saveLocation(player);
  const db = await roundDirectories();
  try {
    const saved: WritableDirectory | undefined =
      (await db.get("parents", key)) ?? (await db.get("parents", legacyKey));
    if (saved) {
      if ((await saved.queryPermission(permission)) !== "granted")
        return { directory: saved };
      const binding = await readBinding(saved, player);
      if (binding.game && binding.agent) return { directory: saved };
    }

    const previousRoot: WritableDirectory | undefined = await db.get(
      "parents",
      player.toLowerCase(),
    );
    if (
      previousRoot &&
      (await previousRoot.queryPermission(permission)) === "granted"
    ) {
      const directory = await openSavedWalletDirectory(
        previousRoot,
        game,
        player,
      );
      if (directory) {
        const binding = await readBinding(directory, player);
        if (binding.game && binding.agent) {
          await db.put("parents", directory, key);
          return { directory };
        }
      }
    }
    return { previousRoot };
  } finally {
    db.close();
  }
}

/** 记住的目录已经用不了（被删、被移走或没有本局存档），需要重新选择。 */
export class SaveFolderMissing extends Error {}
const missingFolder = "找不到原来的存档目录，请再点一次并选择游戏存放的根目录";

/** 浏览器收回权限后，用记住的目录句柄重新申请，只弹授权提示，不用重新选目录。 */
async function requestAccess(dir: WritableDirectory) {
  if ((await dir.requestPermission?.(permission)) !== "granted")
    throw Error("请允许浏览器访问存档目录「" + dir.name + "」");
}

/** 在根目录下找到本局存档；没有就为本局新建，地图文件不会写进上一局。 */
async function openRoundInRoot(
  root: WritableDirectory,
  game: { chainId: number; world: string },
  player: Address,
): Promise<FileSystemDirectoryHandle> {
  const existing = await openSavedWalletDirectory(root, game, player);
  if (existing) return existing;
  const base = await root.getDirectoryHandle(gameFolderName(game), {
    create: true,
  });
  return base.getDirectoryHandle(walletFolderSlug(player), { create: true });
}

/**
 * 打开本局存档目录。优先用记住的目录，没有记住的目录时才弹选择器。
 * 申请权限和弹选择器都必须紧跟用户点击，前面不能有别的异步操作。
 */
export async function folder(player: Address, saved: RoundDirectory) {
  const { game, key } = saveLocation(player);
  let dir: FileSystemDirectoryHandle;
  let root: WritableDirectory | undefined;
  const { directory: existing, previousRoot: remembered } = saved;
  if (existing?.requestPermission) {
    await requestAccess(existing);
    dir = existing;
  } else if (remembered?.requestPermission) {
    await requestAccess(remembered);
    root = remembered;
    try {
      dir = await openRoundInRoot(root, game, player);
    } catch (error) {
      if (error instanceof DOMException && error.name === "NotFoundError")
        throw new SaveFolderMissing(missingFolder);
      throw error;
    }
  } else {
    const picker = (
      window as Window & { showDirectoryPicker?: DirectoryPicker }
    ).showDirectoryPicker;
    if (!picker) throw Error("这个浏览器没有目录选择窗口");
    const startIn = remembered ?? existing;
    const chosen = await picker.call(
      window,
      startIn ? { ...permission, startIn } : permission,
    );
    // 直接选中了本局存档目录也可以用，不在里面再套一层。选到别的存档会报错。
    const picked = await readBinding(chosen, player);
    if (picked.game && picked.agent) dir = chosen;
    else {
      root = chosen;
      dir = await openRoundInRoot(root, game, player);
    }
  }

  const binding = await readBinding(dir, player);
  if (existing && (!binding.game || !binding.agent))
    throw new SaveFolderMissing(missingFolder);
  const round = await snapshot(player);
  const homes: WorldLocation[] = (await read(dir, "homeLocations.json")) ?? [];
  const candidate: WorldLocation | undefined = await read(
    dir,
    "candidate.json",
  );
  const home = round.spawn
    ? [...homes, candidate].find(
        (h) => h && BigInt("0x" + h.hash) === round.spawn,
      )
    : undefined;
  if (round.spawn && !home)
    throw new SaveFolderMissing(
      "本局已出生，但这里没有存档。请再点一次并选择原存档所在的根目录。",
    );
  if (!binding.game) await write(dir, "game.json", game);
  if (!binding.agent) await write(dir, "agent.json", { address: player });
  if (home && !homes.includes(home))
    await write(dir, "homeLocations.json", [home]);
  const db = await roundDirectories();
  try {
    if (root) await db.put("parents", root, player.toLowerCase());
    await db.put("parents", dir, key);
  } finally {
    db.close();
  }
  if (home) return { round, dir, home };
  return { round, dir, candidate };
}
export type GameFolder = NonNullable<Awaited<ReturnType<typeof folder>>>;
export async function spawnAt(
  player: Address,
  playerName: string,
  dir: FileSystemDirectoryHandle,
  home: WorldLocation,
  status: (message: string) => void,
  sign: SpawnSigner,
  burner: Address = player,
) {
  const name = playerName.trim();
  if (!name) throw Error("缺少玩家名字");
  const { registered, spawn, map } = await snapshot(player);
  const homeHash = BigInt("0x" + home.hash);
  if (spawn) {
    if (spawn !== homeHash) throw Error("本局已有其他出生记录，请重新进入");
    status("出生已确认，正在保存进度");
    await write(dir, "homeLocations.json", [home]);
    return;
  }
  await write(dir, "candidate.json", home);
  if (!registered) {
    status("请确认钱包中的玩家注册交易");
    await sign(
      encodeFunctionData({
        abi,
        functionName: "df__registerPlayer",
        args: [name, burner],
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
  if (BigInt(publicSignals[0]) !== homeHash || publicSignals.length !== 9)
    throw Error("出生证明与本局地图不匹配");
  const encoded = encodeBlsProof(buildContractCallArgs(proof, publicSignals));
  status("请确认钱包中的出生交易");
  await sign(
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
  status("正在核对链上出生记录");
  if ((await snapshot(player)).spawn !== homeHash)
    throw Error("未确认出生记录");
  status("出生已确认，正在保存进度");
  await write(dir, "homeLocations.json", [home]);
}

type ExplorationBounds = {
  innerRadius: () => number;
  outerRadius: number;
  hasChunk: (chunk: Rectangle) => boolean;
  area?: MapBounds;
  onAreaComplete?: () => void;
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
  const area = pattern === areaExploration ? bounds?.area : undefined;
  if (pattern === areaExploration && !area) return () => {};
  const areaRoute = area && spiralInArea(area);
  const route = new Pattern(center, explorationChunkSize);
  let next: Rectangle | undefined = areaRoute
      ? areaRoute.next().value || undefined
      : route.fromChunk,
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
  const finished = new Map<number, Rectangle>();
  let retired = 0;
  const advance = (chunk: Rectangle) =>
    areaRoute ? areaRoute.next().value || undefined : route.nextChunk(chunk);
  const stop = () => {
    stopped = true;
    workers.forEach((w) => w.terminate());
  };
  let writing = Promise.resolve();
  const issue = async (worker: Worker) => {
    let skipped = 0;
    while (bounds && !stopped && next) {
      const { x, y } = next.bottomLeft;
      if (
        !areaRoute &&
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
      next = advance(next);
      if (++skipped % 256 === 0)
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    if (stopped) return;
    if (!next) {
      worker.terminate();
      if (++retired === cores) bounds?.onAreaComplete?.();
      return;
    }
    worker.postMessage(
      JSON.stringify({
        ...game.round.map,
        chunkFootprint: next,
        workerIndex: 0,
        totalWorkers: 1,
        jobId: issued++,
      }),
    );
    next = advance(next);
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
