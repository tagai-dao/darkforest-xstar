import runtime from "../../../../contracts/script/multicall3.bytecode?raw";
import { expect, it, vi } from "vitest";
import {
  decodeFunctionData,
  padHex,
  parseAbi,
  stringToHex,
  type Hex,
} from "viem";
import { bsc } from "viem/chains";
import {
  explore,
  folder,
  isExplorableChunk,
  savedRoundDirectory,
  SaveFolderMissing,
  snapshot,
  spawnAt,
} from "./BrowserRound";
import { SpiralPattern } from "../Miner/MiningPatterns";
import {
  areaExploration,
  explorationChunkSize,
  spiralInArea,
} from "./ExplorationArea";
import { sharedMapBounds } from "./SharedMap";
import {
  tagaiMenuName,
  tagaiPlayerName,
} from "../BrowserWallet/tagaiPlayerName";
import { assets } from "../../Frontend/Components/LocalStake";
vi.mock("../Utils/SnarkArgsHelper", () => ({ default: {} }));

it("excludes chunks that cross into the inner circle even when their centers are outside", () => {
  const square = (x: number, y: number) => ({
    bottomLeft: { x, y },
    sideLength: 32,
  });
  expect(isExplorableChunk(square(64, 0), 80, 160)).toBe(false);
  expect(isExplorableChunk(square(96, 0), 80, 160)).toBe(true);
  expect(isExplorableChunk(square(-128, -32), 80, 160)).toBe(true);
  expect(isExplorableChunk(square(128, 32), 80, 160)).toBe(false);
});

it("starts at the first unmined position in an existing spiral", () => {
  const postMessage = vi.fn();
  const terminate = vi.fn();
  vi.stubGlobal(
    "Worker",
    class {
      postMessage = postMessage;
      terminate = terminate;
    },
  );
  try {
    const game = {
      dir: { name: "test" },
      round: { map: {} },
      home: {},
    } as Parameters<typeof explore>[0];
    const stop = explore(
      game,
      { x: 320, y: 0 },
      1,
      "螺旋探索",
      vi.fn(),
      vi.fn(),
      {
        innerRadius: () => 160,
        outerRadius: 1000,
        hasChunk: ({ bottomLeft: { x, y } }) =>
          x === 320 && (y === 0 || y === 32),
      },
    );
    const { chunkFootprint } = JSON.parse(postMessage.mock.calls[0][0]);
    expect(chunkFootprint).toEqual({
      bottomLeft: { x: 352, y: 32 },
      sideLength: 32,
    });
    stop();
    expect(terminate).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllGlobals();
  }
});
it("aligns the selection inward and clips the existing spiral to its rectangle", () => {
  const area = sharedMapBounds(
    { x: 112, y: 68 },
    { x: -74, y: -10 },
    explorationChunkSize,
  );
  expect(area).toEqual({ left: -64, right: 96, bottom: 0, top: 64 });
  const order = [...spiralInArea(area)];
  const center = { x: 16, y: 32 };
  const original = new SpiralPattern(center, explorationChunkSize);
  let next = original.fromChunk;
  const expected = [];
  for (let i = 0; i < 25; i++) {
    const { x, y } = next.bottomLeft;
    if (x >= area.left && x < area.right && y >= area.bottom && y < area.top)
      expected.push(next);
    next = original.nextChunk(next);
  }
  expect(order).toEqual(expected);
  expect(order).toHaveLength(10);
  expect(order[0]).toEqual(original.fromChunk);
});

it("finishes a selected area only after writing all new in-bounds chunks", async () => {
  const workers: StubWorker[] = [];
  class StubWorker {
    onmessage?: (event: { data: string }) => void;
    postMessage = vi.fn();
    terminate = vi.fn();
    constructor() {
      workers.push(this);
    }
  }
  vi.stubGlobal("Worker", StubWorker);
  vi.stubGlobal("navigator", {
    locks: { request: (_key: string, run: () => Promise<void>) => run() },
  });
  const write = vi.fn().mockResolvedValue(undefined);
  const complete = vi.fn();
  const fail = vi.fn();
  const file = {
    getFile: async () => ({ size: 0 }),
    createWritable: async () => ({ write, seek: vi.fn(), close: vi.fn() }),
  };
  const game = {
    dir: { name: "test", getFileHandle: vi.fn().mockResolvedValue(file) },
    round: { map: {} },
    home: {},
  } as unknown as Parameters<typeof explore>[0];
  try {
    const stop = explore(
      game,
      { x: 1024, y: 1024 },
      2,
      areaExploration,
      vi.fn(),
      fail,
      {
        area: { left: 64, bottom: 0, right: 160, top: 32 },
        innerRadius: () => 80,
        outerRadius: 1000,
        hasChunk: ({ bottomLeft: { x } }) => x === 128,
        onAreaComplete: complete,
      },
    );
    expect(workers[0].postMessage).toHaveBeenCalledOnce();
    expect(workers[1].postMessage).not.toHaveBeenCalled();
    expect(workers[1].terminate).toHaveBeenCalledOnce();
    const job = JSON.parse(workers[0].postMessage.mock.calls[0][0]);
    expect(job.chunkFootprint.bottomLeft).toEqual({ x: 96, y: 0 });
    expect(complete).not.toHaveBeenCalled();
    workers[0].onmessage?.({
      data: JSON.stringify([
        { chunkFootprint: job.chunkFootprint, planetLocations: [], perlin: 1 },
        job.jobId,
      ]),
    });
    await vi.waitFor(() => expect(complete).toHaveBeenCalledOnce());
    expect(write).toHaveBeenCalledOnce();
    expect(fail).not.toHaveBeenCalled();
    stop();
  } finally {
    vi.unstubAllGlobals();
  }
});

const directoryStore = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
  close: vi.fn(),
}));
vi.mock("idb", () => ({ openDB: async () => directoryStore }));
vi.mock("../BrowserWallet/tagai", () => ({
  roundWorld: "0x1111111111111111111111111111111111111111",
}));
vi.mock("../BrowserWallet/session", () => ({
  chain: {
    chain: { id: 31337 },
    getChainId: async () => 31337,
    getCode: async () => code,
    getBlockNumber: async () => 123n,
    multicall: (...args: unknown[]) => calls(...args),
  },
}));
const world = "0x1111111111111111111111111111111111111111";
const user = "0x2222222222222222222222222222222222222222";
const locker = "0x3333333333333333333333333333333333333333";
const nft = "0x4444444444444444444444444444444444444444";
const fixed = {
  multicallAddress: bsc.contracts.multicall3.address,
  allowFailure: false,
  blockNumber: 123n,
};
const code = runtime.trim() as Hex;
const calls = vi.fn();
const zero = (size: number) => padHex("0x00", { size });
const client = {
  getChainId: async () => 31337,
  getCode: async () => code,
  getBlockNumber: async () => 123n,
  multicall: calls,
} as unknown as Parameters<typeof snapshot>[1];
it("pins World and NFT stages to verified Multicall3 and ordered target/argument sets", async () => {
  calls
    .mockResolvedValueOnce([
      [zero(34)],
      [zero(32)],
      [zero(32)],
      false,
      [zero(25)],
      [locker],
    ])
    .mockResolvedValueOnce([nft, user])
    .mockResolvedValueOnce([user, 1n])
    .mockResolvedValueOnce([0n]);
  expect((await snapshot(user, client, world)).spawn).toBe(0n);
  expect((await assets(locker, user, client)).id).toBe(0n);
  const row = (name: string, keys: Hex[] = []) => [
    world,
    "getRecord",
    [stringToHex("tbdf" + "\0".repeat(12) + name, { size: 32 }), keys],
  ];
  for (const [request] of calls.mock.calls)
    expect(request).toMatchObject(fixed);
  expect(
    calls.mock.calls.map(([request]) =>
      request.contracts.map(
        (item: { address: string; functionName: string; args: unknown }) => [
          item.address,
          item.functionName,
          item.args,
        ],
      ),
    ),
  ).toEqual([
    [
      row("SnarkConfig"),
      row("Player", [padHex(user)]),
      row("SpawnPlanet", [padHex(user)]),
      [world, "df__gameEnded", undefined],
      row("Ticker"),
      row("GamePassNFT"),
    ],
    [
      [locker, "nft", undefined],
      [locker, "handleRegistry", undefined],
    ],
    [
      [nft, "owner", undefined],
      [nft, "balanceOf", [user]],
    ],
    [[nft, "tokenOfOwnerByIndex", [user, 0n]]],
  ]);
});

it("registers a new player under the TagAI public username", async () => {
  const home = {
    hash: padHex("0x01").slice(2),
    coords: { x: 337, y: -76078 },
  } as Parameters<typeof spawnAt>[3];
  const stream = { write: vi.fn(), close: vi.fn() };
  const dir = {
    getFileHandle: async () => ({ createWritable: async () => stream }),
  } as unknown as FileSystemDirectoryHandle;
  calls.mockResolvedValueOnce([
    [zero(34)],
    [zero(32)],
    [zero(32)],
    false,
    [zero(25)],
    [locker],
  ]);
  const cancelled = new Error("stop after inspecting registration");
  const sign = vi.fn().mockRejectedValue(cancelled);
  const name = tagaiPlayerName(user, "tagai_player", "Another display name");
  await expect(spawnAt(user, name, dir, home, vi.fn(), sign)).rejects.toBe(
    cancelled,
  );
  expect(
    decodeFunctionData({
      abi: parseAbi(["function df__registerPlayer(string,address)"]),
      data: sign.mock.calls[0][0],
    }),
  ).toEqual({
    functionName: "df__registerPlayer",
    args: ["tagai_player", user],
  });
});

it("registers a returning player with the existing browser proxy as burner", async () => {
  const home = {
    hash: padHex("0x01").slice(2),
    coords: { x: 337, y: -76078 },
  } as Parameters<typeof spawnAt>[3];
  const stream = { write: vi.fn(), close: vi.fn() };
  const dir = {
    getFileHandle: async () => ({ createWritable: async () => stream }),
  } as unknown as FileSystemDirectoryHandle;
  calls.mockResolvedValueOnce([
    [zero(34)],
    [zero(32)],
    [zero(32)],
    false,
    [zero(25)],
    [locker],
  ]);
  const proxy = "0x5555555555555555555555555555555555555555";
  const cancelled = new Error("stop after inspecting registration");
  const sign = vi.fn().mockRejectedValue(cancelled);
  await expect(
    spawnAt(user, "tagai_player", dir, home, vi.fn(), sign, proxy),
  ).rejects.toBe(cancelled);
  expect(
    decodeFunctionData({
      abi: parseAbi(["function df__registerPlayer(string,address)"]),
      data: sign.mock.calls[0][0],
    }),
  ).toEqual({
    functionName: "df__registerPlayer",
    args: ["tagai_player", proxy],
  });
});

it("never uses an email-valued TagAI username or display name as the on-chain name", () => {
  expect(tagaiPlayerName(user, "alice@example.com", "Alice")).toBe(
    "Alice · 222222222222",
  );
  expect(tagaiPlayerName(user, "alice@example.com", "alice@example.com")).toBe(
    "df222222222222",
  );
});

it("keeps wallet identifiers out of the lobby account button", () => {
  const address = user;
  const playerName = tagaiPlayerName(address, "alice@example.com", "Alice");
  expect(tagaiMenuName({ address, playerName })).toBe("Alice");
  expect(tagaiMenuName({ address, playerName: "alice_2" })).toBe("alice_2");
  expect(
    tagaiMenuName({ address, playerName: "df222222222222", name: "Alice" }),
  ).toBe("Alice");
  expect(tagaiMenuName({ address, name: address })).toBe("TagAI");
  expect(tagaiMenuName({ address, name: "Alice · 0x2222…2222" })).toBe("Alice");
});

it("restores a confirmed home without sending another spawn transaction", async () => {
  const hash = padHex("0x01");
  const home = {
    hash: hash.slice(2),
    coords: { x: 337, y: -76078 },
  } as Parameters<typeof spawnAt>[3];
  const stream = { write: vi.fn(), close: vi.fn() };
  const getFileHandle = vi.fn(async () => ({
    createWritable: async () => stream,
  }));
  const dir = { getFileHandle } as unknown as FileSystemDirectoryHandle;
  calls.mockResolvedValueOnce([
    [zero(34)],
    [zero(32)],
    [hash],
    false,
    [zero(25)],
    [locker],
  ]);

  const sign = vi.fn();
  await spawnAt(user, "tagai_player", dir, home, vi.fn(), sign);

  expect(getFileHandle).toHaveBeenCalledExactlyOnceWith("homeLocations.json", {
    create: true,
  });
  expect(stream.write).toHaveBeenCalledExactlyOnceWith(JSON.stringify([home]));
  expect(stream.close).toHaveBeenCalledOnce();
  expect(sign).not.toHaveBeenCalled();
});

it("requests permission on the saved account directory without reopening the picker", async () => {
  const requestPermission = vi.fn(async () => "granted" as const);
  const showDirectoryPicker = vi.fn();
  vi.stubGlobal("window", { showDirectoryPicker });
  const directory = {
    queryPermission: vi.fn(async () => "prompt"),
    requestPermission,
    getFileHandle: vi.fn(async (name: string) => {
      if (name === "game.json" || name === "agent.json")
        return {
          getFile: async () => ({
            text: async () =>
              JSON.stringify(
                name === "game.json"
                  ? { chainId: 31337, world }
                  : { address: user },
              ),
          }),
        };
      throw new DOMException("Missing file", "NotFoundError");
    }),
  };
  try {
    directoryStore.get.mockResolvedValueOnce(directory);
    const saved = await savedRoundDirectory(user);
    expect(saved.directory).toBe(directory);
    expect(directoryStore.get).toHaveBeenLastCalledWith(
      "parents",
      "11111111/22222222",
    );
    expect(requestPermission).not.toHaveBeenCalled();
    calls.mockResolvedValueOnce([
      [zero(34)],
      [zero(32)],
      [zero(32)],
      false,
      [zero(25)],
      [locker],
    ]);
    const opening = folder(user, saved);
    expect(requestPermission).toHaveBeenCalledExactlyOnceWith({
      mode: "readwrite",
    });
    const result = await opening;
    expect(result.dir).toBe(directory);
    expect(showDirectoryPicker).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("does not use a previous root as evidence of a save for the current World", async () => {
  const previousRoot = {
    queryPermission: vi.fn(async () => "granted"),
    getDirectoryHandle: vi.fn(async () => {
      throw new DOMException("Missing round", "NotFoundError");
    }),
  };
  directoryStore.get
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce(previousRoot);
  expect(await savedRoundDirectory(user)).toEqual({ previousRoot });
  expect(previousRoot.getDirectoryHandle).toHaveBeenNthCalledWith(
    1,
    "11111111",
  );
  expect(previousRoot.getDirectoryHandle).toHaveBeenNthCalledWith(
    2,
    `31337-${world}`,
  );
});

type FakeDirectory = {
  name: string;
  dirs: Map<string, FakeDirectory>;
  files: Map<string, string>;
  requestPermission: ReturnType<typeof vi.fn>;
  getDirectoryHandle: ReturnType<typeof vi.fn>;
};
/** 内存版目录，权限状态和选择器都可控。 */
function fakeRoot(name: string, permissionResult: PermissionState = "granted") {
  const missing = () => new DOMException("Missing", "NotFoundError");
  const make = (dirName: string): FakeDirectory => {
    const dirs = new Map<string, FakeDirectory>();
    const files = new Map<string, string>();
    const directory = {
      name: dirName,
      dirs,
      files,
      queryPermission: vi.fn(async () => "prompt" as PermissionState),
      requestPermission: vi.fn(async () => permissionResult),
      getDirectoryHandle: vi.fn(
        async (child: string, options?: { create?: boolean }) => {
          if (!dirs.has(child)) {
            if (!options?.create) throw missing();
            dirs.set(child, make(child));
          }
          return dirs.get(child)!;
        },
      ),
      getFileHandle: async (file: string, options?: { create?: boolean }) => {
        if (!files.has(file) && !options?.create) throw missing();
        return {
          getFile: async () => ({ text: async () => files.get(file) ?? "" }),
          createWritable: async () => ({
            write: async (text: string) => void files.set(file, text),
            close: async () => {},
            abort: async () => {},
          }),
        };
      },
    };
    return directory;
  };
  return make(name);
}
const freshRound = () =>
  calls.mockResolvedValueOnce([
    [zero(34)],
    [zero(32)],
    [zero(32)],
    false,
    [zero(25)],
    [locker],
  ]);
type Saved = Parameters<typeof folder>[1];

it("starts a new round in the remembered root by re-requesting access instead of picking again", async () => {
  const showDirectoryPicker = vi.fn();
  vi.stubGlobal("window", { showDirectoryPicker });
  try {
    const root = fakeRoot("A");
    freshRound();
    const result = await folder(user, { previousRoot: root } as never as Saved);
    expect(root.requestPermission).toHaveBeenCalledExactlyOnceWith({
      mode: "readwrite",
    });
    expect(showDirectoryPicker).not.toHaveBeenCalled();
    expect(result.dir).toBe(root.dirs.get("11111111")!.dirs.get("22222222"));
  } finally {
    vi.unstubAllGlobals();
  }
});

it("creates nothing when access to the remembered root is denied", async () => {
  const root = fakeRoot("A", "denied");
  await expect(
    folder(user, { previousRoot: root } as never as Saved),
  ).rejects.toThrow("请允许浏览器访问存档目录「A」");
  expect(root.dirs.size).toBe(0);
});

it("asks for a new choice when the remembered root was deleted", async () => {
  const root = fakeRoot("A");
  root.getDirectoryHandle.mockRejectedValue(
    new DOMException("Missing", "NotFoundError"),
  );
  await expect(
    folder(user, { previousRoot: root } as never as Saved),
  ).rejects.toBeInstanceOf(SaveFolderMissing);
});

it("does not get stuck on a root that lacks the save of a spawned round", async () => {
  calls.mockResolvedValueOnce([
    [zero(34)],
    [zero(32)],
    [padHex("0x1")],
    false,
    [zero(25)],
    [locker],
  ]);
  await expect(
    folder(user, { previousRoot: fakeRoot("A") } as never as Saved),
  ).rejects.toBeInstanceOf(SaveFolderMissing);
});

it("picks a root when none is remembered and accepts the save folder itself", async () => {
  const root = fakeRoot("B");
  const showDirectoryPicker = vi.fn(async () => root);
  vi.stubGlobal("window", { showDirectoryPicker });
  try {
    freshRound();
    const first = await folder(user, {});
    expect(showDirectoryPicker).toHaveBeenCalledWith({ mode: "readwrite" });

    // 误选到本局存档目录时直接使用，不会再套一层。
    const save = root.dirs.get("11111111")!.dirs.get("22222222")!;
    showDirectoryPicker.mockResolvedValueOnce(save);
    freshRound();
    const second = await folder(user, {});
    expect(second.dir).toBe(first.dir);
    expect(save.dirs.size).toBe(0);
  } finally {
    vi.unstubAllGlobals();
  }
});
