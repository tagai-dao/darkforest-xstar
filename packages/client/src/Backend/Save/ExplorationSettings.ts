import { areaExploration, readExplorationArea } from "./ExplorationArea";
import { walletFolderName, type GameId } from "./GameSave";

export const defaultExploration = "螺旋探索";

/** 线程数和探索方式各局共用。 */
const sharedKey = "df.exploration";
/** 暂停只对当前这一局有效，不带到新局。 */
const pausedKey = (game: GameId, wallet: string) =>
  "df.exploration.paused:" + walletFolderName({ game, wallet });

export type ExplorationSettings = {
  cores: number;
  pattern: string;
  paused: boolean;
};

function readShared(): Partial<ExplorationSettings> {
  try {
    return JSON.parse(localStorage.getItem(sharedKey) || "{}") ?? {};
  } catch {
    return {};
  }
}

export function readExploration(
  game: GameId,
  wallet: string,
): ExplorationSettings {
  const { cores = 4, pattern = defaultExploration } = readShared();
  // 选区按局保存。本局还没选过区域时，先从母星螺旋探索。
  const missingArea =
    pattern === areaExploration && !readExplorationArea(game, wallet);
  return {
    cores,
    pattern: missingArea ? defaultExploration : pattern,
    paused: localStorage.getItem(pausedKey(game, wallet)) === "true",
  };
}

/** 只写入改动的项，避免把本局的临时设置带给其他局。 */
export function saveExploration(
  game: GameId,
  wallet: string,
  { paused, ...shared }: Partial<ExplorationSettings>,
) {
  if (Object.keys(shared).length) {
    // 旧版把暂停也存在共用设置里，顺手去掉。
    const { paused: _legacy, ...saved } = readShared();
    localStorage.setItem(sharedKey, JSON.stringify({ ...saved, ...shared }));
  }
  if (paused === true) localStorage.setItem(pausedKey(game, wallet), "true");
  else if (paused === false) localStorage.removeItem(pausedKey(game, wallet));
}
