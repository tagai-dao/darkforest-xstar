import assert from "node:assert/strict";
import { test } from "node:test";
import express from "express";
import { once } from "node:events";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { browserPairing } from "../src/browserPairing";

test("pairing validates key ownership and isolates browser and Agent capabilities", async (t) => {
  const server = express().use(browserPairing()).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const url = "http://127.0.0.1:" + address.port;
  const account = privateKeyToAccount(generatePrivateKey());
  const player = "0x1111111111111111111111111111111111111111";
  const post = (path: string, body: object, token = "") =>
    fetch(url + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify(body),
    });
  const { link, id, agent } = await (await post("/create", { player })).json();
  const browser = link.split(".").at(-1);
  const status = (token: string) =>
    fetch(url + "/status?id=" + id, {
      headers: { Authorization: "Bearer " + token },
    });
  assert.equal((await status("invalid")).status, 403);
  const { world } = await (await status(browser)).json();
  const grantUntil = Math.floor(Date.now() / 1000) + 3600;
  const delegate = account.address;
  const funding = "1000000000000000";
  const message = [
    "DF Browser v1",
    56,
    world,
    player,
    id,
    delegate.toLowerCase(),
    grantUntil,
    funding,
  ].join("\n");
  const signature = await account.signMessage({ message });
  const body = { signature, delegate, grantUntil, funding };
  const bind = "/bind?id=" + id;
  assert.equal((await post(bind, body, agent)).status, 403);
  assert.equal(
    (await post(bind, { ...body, funding: "0" }, browser)).status,
    409,
  );
  assert.equal((await post(bind, body, browser)).status, 200);
  assert.equal((await post(bind, body, browser)).status, 409);
  const paired = await (await status(agent)).json();
  assert.equal(paired.delegate, delegate);
  assert.equal(paired.agent, undefined);
  const tx = { transaction: "0x" + "12".repeat(32) };
  assert.equal((await post("/complete?id=" + id, tx, browser)).status, 403);
  assert.equal((await post("/complete?id=" + id, tx, agent)).status, 200);
  assert.equal(
    (await (await status(browser)).json()).transaction,
    tx.transaction,
  );
});
