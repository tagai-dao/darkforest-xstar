import { useComponentValue } from "@latticexyz/react";
import { singletonEntity } from "@latticexyz/store-sync/recs";
import { useMUD } from "@mud/MUDContext";
import { useStore } from "@hooks/useStore";
import { useWalletClient } from "wagmi";

export const PlayPauseTickButton = () => {
  const {
    network: { waitForTransaction },
    components: { Ticker },
    systemCalls: { tick },
  } = useMUD();
  const ticker = useComponentValue(Ticker, singletonEntity);
  const externalWorldContract = useStore((state) => state.externalWorldContract);
  const { data: walletClient } = useWalletClient();

  const startSeason = async () => {
    try {
      const tx = await externalWorldContract.write.df__unpause([]);
      await waitForTransaction(tx);
    } catch (error) {
      console.error("Error starting season:", error);
    }
  };

  if (!ticker) return <div>Loading...</div>;

  return (
    <div className="flex items-center gap-2">
      <span>{String(ticker.tickRate)} ticks/s</span>
      {ticker.paused ? (
        <button disabled={!walletClient} onClick={startSeason}>
          Start season
        </button>
      ) : (
        <button onClick={tick}>Tick</button>
      )}
    </div>
  );
};
