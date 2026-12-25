import roundsJson from "contracts/rounds.json";

export type KnownRound = {
  address: string;
  blockNumber?: number;
};

const catalog = roundsJson as Partial<Record<string, KnownRound[]>>;

function sameAddress(left: string, right: string) {
  return left.toLowerCase() === right.toLowerCase();
}

/** URL 里的 World 前 8 位或完整地址，统一成可比较的 slug。 */
export function roundSlug(value: string): string {
  return value.toLowerCase().replace(/^0x/, "");
}

export function roundMatches(slug: string, world: string): boolean {
  const value = roundSlug(slug);
  const full = roundSlug(world);
  return value === full.slice(0, 8) || value === full;
}

/** 路径第一段若是 8 位或 40 位十六进制，就当作游戏局地址。 */
export function pathRoundSlug(pathname: string): string | undefined {
  const part = pathname.replace(/\/$/, "").split("/")[1] || "";
  if (/^(?:0x)?[0-9a-f]{8}$/i.test(part) || /^(?:0x)?[0-9a-f]{40}$/i.test(part))
    return part;
}

/** 当前局放在最前，后面接上目录里仍可进入的旧局。 */
export function listRounds(chainId: number, live: KnownRound): KnownRound[] {
  const rounds: KnownRound[] = [{ ...live, address: live.address }];
  for (const item of catalog[String(chainId)] ?? []) {
    if (rounds.some((round) => sameAddress(round.address, item.address)))
      continue;
    rounds.push(item);
  }
  return rounds;
}

export function matchRound(
  slug: string,
  rounds: KnownRound[],
): KnownRound | undefined {
  return rounds.find((round) => roundMatches(slug, round.address));
}

/** 主页没有局地址时用当前局；已知旧局路径则进入那一局。 */
export function resolveRound({
  chainId,
  pathname,
  live,
}: {
  chainId: number;
  pathname: string;
  live: KnownRound;
}): KnownRound {
  const slug = pathRoundSlug(pathname);
  if (!slug) return live;
  return matchRound(slug, listRounds(chainId, live)) ?? live;
}
