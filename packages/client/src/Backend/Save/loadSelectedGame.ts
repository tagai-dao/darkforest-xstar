import { t } from "@frontend/i18n/locale";
import { createPublicClient, type Hex } from "viem";

import type { NetworkConfig } from "../../mud/getNetworkConfig";
import { rpcTransport } from "../../mud/rpcEndpoint";
import { BOARD_LOG_NAME, type BoardPosition, readBoardFile } from "./BoardLog";
import {
  decideGameStatus,
  endedGameNotice,
  type GameId,
  type GameSaveFiles,
  isGameFolderName,
  parseGameFile,
  parseGameSave,
  playedSaveBelongsToChain,
} from "./GameSave";

const SPAWN_PLANET_TABLE =
  "0x74626466000000000000000000000000537061776e506c616e65740000000000";

const worldAbi = [
  {
    type: "function",
    name: "getRecord",
    stateMutability: "view",
    inputs: [
      { name: "tableId", type: "bytes32" },
      { name: "keyTuple", type: "bytes32[]" },
    ],
    outputs: [
      { name: "staticData", type: "bytes" },
      { name: "encodedLengths", type: "bytes32" },
      { name: "dynamicData", type: "bytes" },
    ],
  },
] as const;

export type LoadProgress = {
  done: number;
  total: number;
  label: string;
};

export type LoadedGame = {
  ok: true;
  game: GameId;
  save: GameSaveFiles;
  homeReady: boolean;
  directory: DirectoryHandle;
  boardPosition: BoardPosition;
};

export type RejectedGame = {
  ok: false;
  title: string;
  detail: string;
  reason: "ended" | "other";
};

type DirectoryHandle = FileSystemDirectoryHandle;

async function listFiles(
  dir: DirectoryHandle,
  prefix: string,
  skipBoardDir: boolean,
): Promise<{ path: string; handle: FileSystemFileHandle }[]> {
  const files: { path: string; handle: FileSystemFileHandle }[] = [];
  for await (const [name, handle] of dir.entries()) {
    if (
      prefix === "" &&
      (name === BOARD_LOG_NAME ||
        name === `${BOARD_LOG_NAME}.lock` ||
        (name.startsWith(`${BOARD_LOG_NAME}.compact-`) &&
          name.endsWith(".tmp")))
    )
      continue;
    // 地图已经收成一个日志时，不再打开 knownBoard 里的旧文件。
    if (skipBoardDir && prefix === "" && name === "knownBoard") {
      continue;
    }
    const path = prefix ? `${prefix}/${name}` : name;
    if (handle.kind === "file") {
      files.push({ path, handle: handle as FileSystemFileHandle });
    } else {
      files.push(
        ...(await listFiles(handle as DirectoryHandle, path, skipBoardDir)),
      );
    }
  }
  return files;
}

async function readFiles(
  entries: { path: string; handle: FileSystemFileHandle }[],
  onProgress: (progress: LoadProgress) => void,
): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  let done = 0;
  for (const entry of entries) {
    files.set(entry.path, await (await entry.handle.getFile()).text());
    done += 1;
    onProgress({
      done,
      total: entries.length,
      label: t("正在读取文件"),
    });
  }
  return files;
}

function addressKey(player: string): Hex {
  return `0x${player.toLowerCase().replace(/^0x/, "").padStart(64, "0")}`;
}

function uint256FromStatic(data: Hex): bigint {
  if (!data || data === "0x") {
    return 0n;
  }
  return BigInt(data);
}

type GameNetwork = Pick<NetworkConfig, "chain" | "provider" | "worldAddress">;

async function readSpawnPlanet(
  network: GameNetwork,
  player: string,
): Promise<bigint> {
  const client = createPublicClient({
    chain: network.chain,
    transport: rpcTransport(network.chain.id, network.provider.jsonRpcUrl),
  });
  if ((await client.getChainId()) !== network.chain.id) {
    throw new Error("RPC chain does not match the selected game");
  }
  const record = await client.readContract({
    address: network.worldAddress as Hex,
    abi: worldAbi,
    functionName: "getRecord",
    args: [SPAWN_PLANET_TABLE as Hex, [addressKey(player)]],
  });
  return uint256FromStatic(record[0]);
}

async function walletDirectories(
  root: DirectoryHandle,
): Promise<DirectoryHandle[]> {
  const wallets: DirectoryHandle[] = [];
  for await (const [, handle] of root.entries()) {
    if (handle.kind !== "directory") {
      continue;
    }
    const dir = handle as DirectoryHandle;
    try {
      await dir.getFileHandle("agent.json");
      wallets.push(dir);
    } catch {
      // 这一层不是钱包目录。
    }
  }
  return wallets;
}

export async function loadSelectedGame(
  root: DirectoryHandle,
  network: GameNetwork,
  onProgress: (progress: LoadProgress) => void,
): Promise<LoadedGame | RejectedGame> {
  onProgress({ done: 0, total: 0, label: t("正在查看目录") });
  // 新目录名只有 World 前 8 位，完整 World 要从 game.json 读。
  // 钱包目录也是 8 位，里面有 agent.json 时按钱包目录处理。
  let walletHasAgent = false;
  try {
    await root.getFileHandle("agent.json");
    walletHasAgent = true;
  } catch {
    walletHasAgent = false;
  }
  const gameFolder = isGameFolderName(root.name) && !walletHasAgent;
  let wallet = root;
  let game: GameId | undefined;

  if (gameFolder) {
    const wallets = await walletDirectories(root);
    if (wallets.length === 0) {
      return {
        ok: false,
        reason: "other",
        title: t("游戏还未开始"),
        detail: t("这个游戏目录里还没有钱包存档。"),
      };
    }
    if (wallets.length > 1) {
      return {
        ok: false,
        reason: "other",
        title: t("请改选钱包目录"),
        detail: t("这个游戏目录里有多个钱包。请选择其中一个钱包目录。"),
      };
    }
    wallet = wallets[0];
  }

  let gameText: string | undefined;
  try {
    const handle = await wallet.getFileHandle("game.json");
    gameText = await (await handle.getFile()).text();
  } catch {
    gameText = undefined;
  }
  if (gameText) {
    try {
      game = parseGameFile(gameText);
    } catch (error) {
      return {
        ok: false,
        reason: "other",
        title: t("存档无法读取"),
        detail:
          error instanceof Error ? error.message : t("game.json 无法读取"),
      };
    }
  }
  if (!game) {
    return {
      ok: false,
      reason: "other",
      title: t("游戏还未开始"),
      detail: t("这份存档没有 game.json，看不出是哪一局。"),
    };
  }

  let boardHandle: FileSystemFileHandle | undefined;
  try {
    boardHandle = await wallet.getFileHandle(BOARD_LOG_NAME);
  } catch {
    // Older saves put their map in the knownBoard directory.
  }
  const entries = await listFiles(wallet, "", boardHandle !== undefined);
  const files = await readFiles(entries, onProgress);
  if (!files.has("agent.json")) {
    return {
      ok: false,
      reason: "other",
      title: t("游戏还未开始"),
      detail: t("目录里没有 agent.json。"),
    };
  }

  // 链 ID 和 World 对得上才是这一局；对不上的存档不再使用。
  const status = decideGameStatus(game, {
    chainId: network.chain.id,
    world: network.worldAddress,
  });
  if (status === "ended") {
    return { ok: false, reason: "ended", ...endedGameNotice };
  }

  const save = parseGameSave(files);
  if (save.homeLocations.length > 0) {
    let spawnPlanet: bigint;
    try {
      spawnPlanet = await readSpawnPlanet(network, save.agent.address);
    } catch {
      return {
        ok: false,
        reason: "other",
        title: t("读不到当前游戏"),
        detail: t("链上读不到这只钱包的出生星。"),
      };
    }
    if (!playedSaveBelongsToChain(save.homeLocations, spawnPlanet)) {
      return { ok: false, reason: "ended", ...endedGameNotice };
    }
  }

  const boardPosition: BoardPosition = { offset: 0 };
  if (boardHandle) {
    const { chunks } = await readBoardFile(
      await boardHandle.getFile(),
      boardPosition,
    );
    save.chunks = chunks;
  }
  return {
    ok: true,
    game,
    save,
    homeReady: save.homeLocations.length > 0,
    directory: wallet,
    boardPosition,
  };
}
