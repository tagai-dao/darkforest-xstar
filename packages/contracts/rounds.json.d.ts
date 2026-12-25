declare const rounds: Partial<
  Record<
    string,
    { round: number; address: `0x${string}`; blockNumber?: number }[]
  >
>;
export default rounds;
