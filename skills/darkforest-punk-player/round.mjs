/** 游戏站点。主人发来的 Skill 链接优先；没有时用上线站点。 */
export const GAME_ORIGIN = (
  process.env.DF_GAME_ORIGIN || "https://starlinkdf.tagai.fun"
).replace(/\/$/, "");

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function address(value) {
  requireValue(
    typeof value === "string" &&
      /^0x[0-9a-f]{40}$/i.test(value) &&
      !/^0x0{40}$/i.test(value),
    "round.json World is invalid",
  );
  return value.toLowerCase();
}

/** 从当前游戏站点读取本局链、RPC 和 World。不要改用粘贴指令里的地址。 */
export async function loadRound(origin = GAME_ORIGIN) {
  const site = new URL(origin);
  const loopback =
    site.protocol === "http:" &&
    (site.hostname === "127.0.0.1" || site.hostname === "localhost");
  if (site.protocol !== "https:" && !loopback)
    throw new Error("Use the HTTPS game origin, or a loopback game site");
  const response = await fetch(new URL("/round.json", site), {
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  requireValue(response.ok, "Could not read round.json from the game site");
  const round = await response.json();
  requireValue(Number.isInteger(round.chainId) && round.chainId > 0, "Missing chainId");
  requireValue(typeof round.rpc === "string" && round.rpc, "Missing rpc");
  const world = address(round.world);
  const gamePath =
    typeof round.gamePath === "string" && round.gamePath.startsWith("/")
      ? round.gamePath
      : "/" + world.slice(2, 10);
  return {
    origin: site.origin,
    chainId: round.chainId,
    rpc: round.rpc,
    world,
    initialBlock: round.initialBlock ?? null,
    gamePath,
    gameUrl: round.gameUrl || site.origin + gamePath,
    docsUrl: round.docsUrl || site.origin + "/docs/overview",
    skillUrl:
      round.skillUrl ||
      site.origin + "/skills/darkforest-punk-player/SKILL.md",
    roundUrl: site.origin + "/round.json",
  };
}
