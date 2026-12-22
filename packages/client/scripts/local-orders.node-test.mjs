import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test, mock } from "node:test";
import assert from "node:assert/strict";
import { orderRelay } from "./local-orders.ts";

const player = "0x1111111111111111111111111111111111111111";
const world = "0x2222222222222222222222222222222222222222";
const order = { chainId: 31337, player, world, call: "df__moveBls" };
let directory;
let storage;
const servers = new Set();

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "df-agent-pair-"));
  storage = join(directory, "pairings.json");
});

afterEach(async () => {
  for (const server of servers) server.closeAllConnections();
  await Promise.all([...servers].map(stop));
  rmSync(directory, { recursive: true, force: true });
  mock.restoreAll();
});

async function stop(server) {
  if (!servers.delete(server)) return;
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
}

async function start() {
  const middleware = orderRelay(storage);
  const server = createServer((req, res) =>
    middleware(req, res, () => {
      res.statusCode = 404;
      res.end();
    }),
  );
  servers.add(server);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw Error("Missing test port");
  const origin = "http://127.0.0.1:" + address.port;
  const post = async (body, token = "", browser = true) => {
    const response = await fetch(origin + "/df-order", {
      method: "POST",
      headers: {
        ...(browser && { Origin: origin }),
        ...(token && { Authorization: "Bearer " + token }),
      },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
  const pair = async (expiresAt = Date.now() + 60_000) => {
    const paired = await post({ op: "pair", ...order, expiresAt });
    assert.equal(paired.status, 200);
    return paired.body;
  };
  return { post, pair, stop: () => stop(server) };
}

async function pendingOrder(post, credential, lease) {
  const request = post(order, credential.token, false);
  let id;
  for (let attempt = 0; attempt < 20 && !id; attempt++) {
    const next = await post(
      { op: "next", lease, reader: credential.reader },
      credential.token,
    );
    id = next.body.id;
    if (id) assert.deepEqual(next.body.order, order);
    else await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.ok(id, "Agent order was not received");
  return { id, request };
}

test("pauses an existing pair on exit, drops the pending order, and resumes with the same credential", async () => {
  const { post, pair } = await start();
  const credential = await pair();
  const browser = (op, lease, extra = {}) =>
    post({ op, lease, reader: credential.reader, ...extra }, credential.token);
  assert.equal((await browser("next", "first")).status, 200);
  const { request } = await pendingOrder(post, credential, "first");
  assert.equal((await browser("disconnect", "first")).status, 200);
  assert.ok((await request).body.error.includes("已离线"));
  assert.equal((await browser("next", "first")).status, 409);
  assert.match(
    (await post(order, credential.token, false)).body.error,
    /未连接/,
  );

  assert.deepEqual((await browser("next", "second")).body, {});
  // A late unload from the old page cannot disconnect the new lease.
  await browser("disconnect", "first");
  const second = await pendingOrder(post, credential, "second");
  await browser("finish", "second", {
    id: second.id,
    result: { hash: "confirmed" },
  });
  assert.deepEqual((await second.request).body, { hash: "confirmed" });
});

test("keeps the credential on relay restart and makes manual revocation durable", async () => {
  const first = await start();
  const { token, reader } = await first.pair();
  const disk = readFileSync(storage, "utf8");
  assert.ok(!disk.includes(token));
  assert.ok(!disk.includes(reader));
  await first.stop();

  const second = await start();
  assert.equal((await second.post(order, token, false)).status, 409);
  assert.equal(
    (await second.post({ op: "next", lease: "reopened", reader }, token))
      .status,
    200,
  );
  assert.equal((await second.post({ op: "close", reader }, token)).status, 200);
  await second.stop();

  const third = await start();
  assert.equal(
    (await third.post({ op: "next", lease: "revoked", reader }, token)).status,
    410,
  );
  assert.equal((await third.post(order, token, false)).status, 410);
});

test("rejects a different player or World and expires the original credential", async () => {
  const wallTime = Date.now();
  let clock = wallTime;
  mock.method(Date, "now", () => clock);
  const { post, pair } = await start();
  const credential = await pair(wallTime + 12_000);
  const { token, reader } = credential;
  assert.equal(
    (await post({ op: "next", lease: "page", reader }, token)).status,
    200,
  );
  assert.equal(
    (await post({ ...order, player: world }, token, false)).status,
    403,
  );
  assert.equal(
    (await post({ ...order, world: player }, token, false)).status,
    403,
  );
  assert.equal(
    (await post({ op: "next", lease: "other-page", reader }, token)).status,
    409,
  );
  clock = wallTime + 12_000;
  assert.equal((await post(order, token, false)).status, 410);
  assert.equal(
    (await post({ op: "next", lease: "page", reader }, token)).status,
    410,
  );
});
