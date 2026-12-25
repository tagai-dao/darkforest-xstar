import roundsJson from "../../contracts/rounds.json";

export type CatalogRound = {
  round: number;
  address: string;
  blockNumber?: number;
};

const catalog = roundsJson as Partial<Record<string, CatalogRound[]>>;

/** 部署后写入 rounds.json 的各期记录，API 启动时同步进库。 */
export function catalogRounds(chainId?: number): {
  chainId: number;
  rounds: CatalogRound[];
}[] {
  return Object.entries(catalog)
    .map(([id, rounds]) => ({
      chainId: Number(id),
      rounds: rounds ?? [],
    }))
    .filter(
      (entry) =>
        Number.isSafeInteger(entry.chainId) &&
        entry.chainId > 0 &&
        (chainId === undefined || entry.chainId === chainId),
    );
}
