import { spawnSync } from "node:child_process";
import {
  chmodSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { roundMap } from "./round-map.mjs";

const chainId = roundMap.chainId;
const world = roundMap.world.toLowerCase();
const gameName = world.slice(2, 10);
const legacyGameName = `${chainId}-${world}`;
const walletName = (player) => player.slice(2, 10);
const keyFile = "game-wallet.json";
const castEnv = { ...process.env };
for (const name of ["CAST_PASSWORD", "ETH_PASSWORD", "ETH_KEYSTORE_ACCOUNT"]) {
  delete castEnv[name];
}

function address(value) {
  if (
    typeof value !== "string" ||
    !/^0x[0-9a-f]{40}$/i.test(value) ||
    BigInt(value) === 0n
  ) {
    throw new Error("Invalid EVM address.");
  }
  return value.toLowerCase();
}

function stat(path) {
  try {
    return lstatSync(path);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

function readJson(path) {
  if (!stat(path)?.isFile())
    throw new Error(`Expected a regular file at ${path}.`);
  const contents = readFileSync(path, "utf8");
  try {
    return JSON.parse(contents);
  } catch {
    throw new Error(`Invalid JSON in ${path}.`);
  }
}

function writeNewJson(path, data) {
  writeFileSync(path, JSON.stringify(data, null, 2) + "\n", {
    mode: 0o600,
    flag: "wx",
  });
}

function cast(args, interactive) {
  if (interactive && !process.stdin.isTTY) {
    throw new Error("Open a local terminal to enter the wallet password.");
  }
  const result = spawnSync("cast", args, {
    env: castEnv,
    encoding: "utf8",
    stdio: interactive ? ["inherit", "pipe", "inherit"] : "pipe",
  });
  if (result.error) throw result.error;
  return result;
}

function unlock(keystore, player) {
  const result = cast(["wallet", "address", "--keystore", keystore], true);
  if (result.status !== 0 || address(result.stdout.trim()) !== player) {
    throw new Error("Could not unlock the saved player address.");
  }
}

function create(root) {
  if (!process.stdin.isTTY)
    throw new Error("Open a local terminal to create the game wallet.");
  if (!stat(root)?.isDirectory())
    throw new Error("Choose an existing Agent root folder.");
  const gameFolder = join(root, gameName);
  if (!stat(gameFolder))
    mkdirSync(gameFolder, { mode: 0o700, recursive: true });
  if (!stat(gameFolder)?.isDirectory())
    throw new Error("Expected a game directory.");

  const staged = mkdtempSync(join(gameFolder, ".game-wallet-"));
  try {
    const result = cast(["wallet", "new", "--json", staged, keyFile], true);
    if (result.status !== 0)
      throw new Error("Game wallet creation did not complete.");

    const [{ address: createdAddress }] = JSON.parse(result.stdout);
    const player = address(createdAddress);
    const keyPath = join(staged, keyFile);
    if (readJson(keyPath).version !== 3)
      throw new Error("Expected a Web3 Secret Storage v3 keystore.");
    chmodSync(keyPath, 0o600);
    if (
      cast(
        ["wallet", "address", "--keystore", keyPath, "--password", ""],
        false,
      ).status === 0
    ) {
      throw new Error("Choose a non-empty password.");
    }
    console.error("Re-enter the password to verify the new game wallet.");
    unlock(keyPath, player);

    const folder = join(gameFolder, walletName(player));
    if (stat(folder))
      throw new Error("The address already has a wallet folder.");
    const agent = { address: player, accountType: "game" };
    writeNewJson(join(staged, "agent.json"), agent);
    writeNewJson(join(staged, "game.json"), { chainId, world });
    renameSync(staged, folder);
    return { ...agent, folder };
  } finally {
    rmSync(staged, { recursive: true, force: true });
  }
}

function inspect(folder) {
  const parent = basename(dirname(folder));
  if (parent !== gameName && parent !== legacyGameName) {
    throw new Error("The wallet folder belongs to a different game.");
  }
  const agent = readJson(join(folder, "agent.json"));
  const player = address(agent.address);
  const folderName = basename(folder);
  if (folderName !== walletName(player) && folderName !== player)
    throw new Error("The saved address does not match the wallet folder.");
  const legacy = !Object.hasOwn(agent, "accountType");
  const accountType = legacy ? "legacy" : agent.accountType;
  const gamePath = join(folder, "game.json");
  if (!legacy || stat(gamePath)) {
    const game = readJson(gamePath);
    if (game.chainId !== chainId || address(game.world) !== world) {
      throw new Error("The wallet folder belongs to a different game.");
    }
  }
  const keyPath = join(folder, keyFile);
  const key = stat(keyPath);
  if (accountType === "game") {
    if (
      !key?.isFile() ||
      (key.mode & 0o077) !== 0 ||
      readJson(keyPath).version !== 3
    ) {
      throw new Error(
        "Expected a private Web3 Secret Storage v3 game-wallet.json (mode 0600).",
      );
    }
  } else if (key || (accountType !== "binance" && !legacy)) {
    throw new Error("The saved account type and keystore do not match.");
  }
  return { address: player, accountType, folder };
}

try {
  const [command, path, ...extra] = process.argv.slice(2);
  if (
    !path ||
    extra.length ||
    !["create", "inspect", "unlock"].includes(command)
  ) {
    throw new Error(
      "Usage: node game-wallet.mjs create <agent-root> | inspect <wallet-folder> | unlock <wallet-folder>",
    );
  }
  const folder = resolve(path);
  const result = command === "create" ? create(folder) : inspect(folder);
  if (command === "unlock") {
    if (result.accountType !== "game")
      throw new Error("Only a game wallet is unlocked locally.");
    unlock(join(folder, keyFile), result.address);
  }
  console.log(JSON.stringify(result));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
