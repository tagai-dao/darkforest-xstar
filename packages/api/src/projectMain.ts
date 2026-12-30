import { createPublicClient, http } from "viem";
import { bsc } from "viem/chains";

import {
  CommunityClaimsProjector,
  graphClaimQuery,
} from "./communityClaimsProjector";
import { loadProjectConfig } from "./config";
import { LeaderboardDb } from "./db";
import { LeaderboardProjector } from "./projector";
import { RewardProjector } from "./rewardProjector";

const main = async () => {
  const config = loadProjectConfig();
  const db = new LeaderboardDb(config.databaseUrl);
  await db.init();

  const projector = new LeaderboardProjector(db, config);
  console.log(
    `[project] writing leaderboard from indexer ${config.indexerUrl} → MySQL`,
  );
  const rpcUrl = process.env.RPC_HTTP_URL;
  if (config.chainId !== bsc.id || !rpcUrl) {
    console.log("[rewards] BSC RPC not configured; reward projection disabled");
    await projector.run();
    return;
  }
  const client = createPublicClient({
    chain: bsc,
    transport: http(rpcUrl, { timeout: 15_000, retryCount: 2 }),
  });
  const graphKey = process.env.DFX_GRAPH_API_KEY?.trim();
  const communityClaims = graphKey
    ? new CommunityClaimsProjector(
        db.communityClaims,
        graphClaimQuery(graphKey),
      )
    : undefined;
  console.log(
    communityClaims && process.env.DFX_POOL_CREATION_BLOCK
      ? "[rewards] Graph single-pool community claims enabled"
      : "[rewards] Graph community claims require DFX_GRAPH_API_KEY and DFX_POOL_CREATION_BLOCK",
  );
  const rewards = new RewardProjector(
    db.rewards,
    client,
    config.worldAddress,
    process.env.DFX_POOL_CREATION_BLOCK
      ? BigInt(process.env.DFX_POOL_CREATION_BLOCK)
      : undefined,
    communityClaims,
  );
  await Promise.all([projector.run(), rewards.run()]);
};

main().catch((error) => {
  console.error("[project] fatal:", error);
  process.exit(1);
});
