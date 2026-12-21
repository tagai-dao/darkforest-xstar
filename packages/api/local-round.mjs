import { loadProjectConfig } from "./src/config.ts";
import { LeaderboardDb } from "./src/db.ts";
import { LeaderboardServer } from "./src/server.ts";
import { LeaderboardProjector } from "./src/projector.ts";
import { RewardProjector } from "./src/rewardProjector.ts";
import { createPublicClient, http } from "viem";
import { bsc } from "viem/chains";
const config = loadProjectConfig();
if (
  config.chainId !== 31337 ||
  new URL(config.indexerUrl).hostname !== "127.0.0.1"
)
  throw Error("Local indexer required");
const url = process.env.RPC_HTTP_URL;
if (new URL(url).hostname !== "127.0.0.1") throw Error("Local RPC required");
const client = createPublicClient({
  chain: {
    ...bsc,
    id: 31337,
    contracts: {
      multicall3: {
        address: bsc.contracts.multicall3.address,
        blockCreated: 0,
      },
    },
  },
  transport: http(url, {
    batch: false,
    retryCount: 1,
    fetchOptions: { redirect: "error" },
  }),
});
if ((await client.getChainId()) !== 31337) throw Error("Local chain required");
const db = new LeaderboardDb(config.databaseUrl);
await db.init();
const board = new LeaderboardProjector(db, config);
const rewards = new RewardProjector(
  db.rewards,
  client,
  config.worldAddress,
  config.initialBlockNumber,
);
const api = new LeaderboardServer(db);
api.setupRoutes();
api.httpServer.listen(Number(process.env.PORT ?? 4100), "127.0.0.1", () =>
  console.log("local API ready"),
);
void board.run();
void rewards.run();
