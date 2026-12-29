import { listRounds } from "@mud/knownRounds";

import { API_BASE_URL } from "./homeLeaderboard";

export type HomeRound = {
  round: number;
  world: string;
  initialBlock: number | null;
  gamePath: string;
  current: boolean;
};

export type HomeRoundList = {
  chainId: number;
  currentRound: number | null;
  rounds: HomeRound[];
};

/** 期数来自 API，链接只能指向本版允许进入的 World。 */
export async function fetchHomeRounds(
  chainId: number,
  selected: string,
): Promise<HomeRoundList | undefined> {
  const allowed = new Set(
    listRounds(chainId, { address: selected }).map((item) =>
      item.address.toLowerCase(),
    ),
  );
  if (allowed.size < 2) return;
  try {
    const response = await fetch(`${API_BASE_URL}/api/rounds/${chainId}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return;
    const payload = (await response.json()) as Partial<HomeRoundList>;
    if (payload.chainId !== chainId || !Array.isArray(payload.rounds)) return;
    return {
      chainId,
      currentRound: payload.currentRound ?? null,
      rounds: payload.rounds.filter(
        (round) =>
          Number.isSafeInteger(round.round) &&
          typeof round.world === "string" &&
          allowed.has(round.world.toLowerCase()) &&
          round.gamePath === "/" + round.world.slice(2, 10).toLowerCase(),
      ),
    };
  } catch {
    return;
  }
}
