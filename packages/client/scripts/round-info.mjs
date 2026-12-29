import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const worlds = JSON.parse(
  readFileSync(join(here, "../../contracts/worlds.json"), "utf8"),
);
const roundsCatalog = JSON.parse(
  readFileSync(join(here, "../../contracts/rounds.json"), "utf8"),
);

function address(value) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(value || "") || /^0x0{40}$/.test(value))
    throw new Error("Missing World address");
  return value.toLowerCase();
}

function slug(world) {
  return address(world).slice(2, 10);
}

/** 生成本局给 Agent 读的站点说明。链上细节仍由 Agent 再读合约。 */
export function buildRoundInfo({
  origin,
  chainId,
  rpc,
  world,
  initialBlock,
  catalog = roundsCatalog[String(chainId)] ?? [],
} = {}) {
  const site = new URL(origin);
  const liveWorld = address(world);
  const previousRounds = catalog
    .filter((round) => address(round.address) !== liveWorld)
    .map((round) => ({
      world: address(round.address),
      initialBlock:
        round.blockNumber == null ? null : Number(round.blockNumber),
      gamePath: "/" + slug(round.address),
      gameUrl: site.origin + "/" + slug(round.address),
    }));
  return {
    origin: site.origin,
    chainId: Number(chainId),
    rpc,
    world: liveWorld,
    initialBlock: initialBlock == null ? null : Number(initialBlock),
    gamePath: "/" + slug(liveWorld),
    gameUrl: site.origin + "/" + slug(liveWorld),
    docsUrl: site.origin + "/docs/overview",
    skillUrl: site.origin + "/skills/darkforest-punk-player/SKILL.md",
    roundUrl: site.origin + "/round.json",
    previousRounds,
  };
}

export function productionRoundInfo(
  origin = process.env.DF_GAME_ORIGIN || "https://df.tagai.fun",
) {
  return bscRoundInfo(origin, worlds["56"], roundsCatalog["56"] ?? []);
}

export function bscRoundInfo(origin, live, catalog) {
  if (!live && !catalog.length) {
    return {
      origin: new URL(origin).origin,
      chainId: 56,
      status: "pending",
      previousRounds: [],
    };
  }
  const latest = catalog[0];
  if (
    !live ||
    !latest ||
    address(latest.address) !== address(live.address) ||
    !Number.isSafeInteger(live.blockNumber) ||
    live.blockNumber < 1 ||
    latest.blockNumber !== live.blockNumber ||
    latest.round !== catalog.length ||
    !catalog.every((entry, i) => entry.round === catalog.length - i)
  )
    throw Error(
      "BSC World, deployment block and rounds.json must agree before release",
    );
  return buildRoundInfo({
    origin,
    chainId: 56,
    rpc: process.env.VITE_DEFAULT_RPC || "https://bsc.publicnode.com",
    world: live.address,
    initialBlock: live.blockNumber,
    catalog,
  });
}

export function localRoundInfo(origin) {
  return buildRoundInfo({
    origin,
    chainId: Number(process.env.VITE_CHAIN_ID || 31337),
    rpc: process.env.VITE_DEFAULT_RPC || "http://127.0.0.1:8545",
    world: process.env.VITE_LOCAL_WORLD,
    initialBlock: process.env.VITE_LOCAL_INITIAL_BLOCK,
  });
}
