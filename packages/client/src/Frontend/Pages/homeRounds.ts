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

/** 首页往期列表只信 API，期数不在页面上自己排。 */
export async function fetchHomeRounds(
  chainId: number,
): Promise<HomeRoundList | undefined> {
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
          typeof round.gamePath === "string",
      ),
    };
  } catch {
    return;
  }
}
