import assert from "node:assert/strict";
import test from "node:test";
import { installRpc } from "./rpc-failover.mjs";

const primary = "https://bsc-mainnet.nodereal.io/v1/test";
const backup = "https://bsc-mainnet.infura.io/v3/test";
const quota = (status) =>
  Response.json(
    {
      jsonrpc: "2.0",
      id: 1,
      error: {
        code: -32005,
        message: "You've reached your monthly quota limit.",
      },
    },
    { status },
  );
const ok = () => Response.json({ jsonrpc: "2.0", id: 1, result: [] });
const config = () => ({ RPC_HTTP_URL: primary, RPC_HTTP_FALLBACK_URL: backup });
const init = {
  method: "POST",
  body: JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "eth_getLogs",
    params: [
      {
        address: "0xBd330f0C3A7Bc0Dd61Ab7F51c1923e8606731d57",
        fromBlock: "0x87b9059",
        toBlock: "0x87b924c",
      },
    ],
  }),
};

for (const status of [429, 200]) {
  test(
    "monthly quota HTTP " +
      status +
      " retries the identical range and recovers",
    async () => {
      const env = config(),
        urls = [];
      let clock = 0;
      const run = installRpc(
        env,
        async (url, options) => {
          urls.push(url);
          assert.equal(options.body, init.body);
          assert.equal(options.redirect, "error");
          return urls.length === 1 ? quota(status) : ok();
        },
        () => clock,
      );
      assert(!env.RPC_HTTP_URL.includes("test"));
      const get = () => run(env.RPC_HTTP_URL, init);
      assert.deepEqual((await (await get()).json()).result, []);
      await get();
      clock += 3600000;
      await get();
      await get();
      assert.deepEqual(urls, [primary, backup, backup, primary, primary]);
    },
  );
}
test("ordinary throttle and RPC failures stay with the original provider", async () => {
  const env = config(),
    responses = [
      Response.json(
        { error: { code: -32005, message: "rate limit" } },
        { status: 429 },
      ),
      Response.json({ error: { message: "execution reverted" } }),
      ok(),
    ];
  const run = installRpc(env, async (url) => {
    assert.equal(url, primary);
    return responses.shift();
  });
  assert.equal((await run(env.RPC_HTTP_URL, init)).status, 429);
  assert.equal(
    (await (await run(env.RPC_HTTP_URL, init)).json()).error.message,
    "execution reverted",
  );
  assert((await run(env.RPC_HTTP_URL, init)).ok);
});
test("no backup preserves the quota error and leaves unrelated fetch alone", async () => {
  const env = { RPC_HTTP_URL: primary },
    other = "http://127.0.0.1:3101/readyz",
    urls = [];
  const run = installRpc(env, async (url) => {
    urls.push(url);
    return quota(429);
  });
  assert.equal((await run(env.RPC_HTTP_URL, init)).status, 429);
  await run(other);
  assert.deepEqual(urls, [primary, other]);
});
test("backup network errors do not reveal the API key or loop", async () => {
  const env = config(),
    urls = [];
  const run = installRpc(env, async (url) => {
    urls.push(url);
    if (url === primary) return quota(429);
    throw Error(backup);
  });
  await assert.rejects(run(env.RPC_HTTP_URL, init), {
    message: "Indexer RPC network error",
  });
  assert.deepEqual(urls, [primary, backup]);
});
test("a failed hourly probe keeps Infura active without concurrent primary requests", async () => {
  const env = config(),
    urls = [];
  let now = 10;
  const run = installRpc(
    env,
    async (url) => {
      urls.push(url);
      return url === primary ? quota(429) : ok();
    },
    () => now,
  );
  const get = () => run(env.RPC_HTTP_URL, init);
  await get();
  now += 3600000;
  const probe = get();
  await get();
  await probe;
  await get();
  assert.deepEqual(urls, [primary, backup, primary, backup, backup, backup]);
});
test("reject a non-BSC backup or a competing WebSocket transport", () => {
  assert.throws(
    () =>
      installRpc(
        { ...config(), RPC_HTTP_FALLBACK_URL: "https://example.org" },
        fetch,
      ),
    /Infura/,
  );
  assert.throws(
    () => installRpc({ ...config(), RPC_WS_URL: "ws://localhost" }, fetch),
    /RPC_WS_URL/,
  );
});
