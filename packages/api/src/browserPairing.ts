import { randomBytes } from "node:crypto";

import express from "express";
import { isAddress, isHex, verifyMessage, zeroAddress } from "viem";

import worlds from "../../contracts/worlds.json";

const published = (worlds as Record<string, { address: string } | undefined>)[
  "56"
];
type Pair = {
  agent: string;
  browser: string;
  player: string;
  expires: number;
  grantUntil: number;
  funding: string;
  delegate?: string;
  signature?: string;
  transaction?: string;
};

const secret = () => randomBytes(32).toString("hex");

// Short-lived rendezvous only. A completion notification never grants authority.
export function browserPairing(
  world = published?.address.toLowerCase(),
): express.Router {
  const pairs = new Map<string, Pair>();
  const router = express.Router();
  if (!world || world === zeroAddress || !isAddress(world))
    return router.use((_request, response) => {
      response.sendStatus(503);
    });
  router.use(express.json({ limit: "2kb" }));
  router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    const now = Date.now();
    for (const [id, pair] of pairs) if (pair.expires <= now) pairs.delete(id);
    next();
  });
  router.post("/create", (req, res) => {
    const player = req.body?.player;
    if (
      typeof player !== "string" ||
      !isAddress(player) ||
      player === zeroAddress
    ) {
      res.sendStatus(400);
      return;
    }
    if (pairs.size >= 512) {
      res.sendStatus(429);
      return;
    }
    const id = secret();
    const pair: Pair = {
      agent: secret(),
      browser: secret(),
      player: player.toLowerCase(),
      expires: Date.now() + 300000,
      grantUntil: 0,
      funding: "0",
    };
    pairs.set(id, pair);
    res.json({
      id,
      agent: pair.agent,
      expires: pair.expires,
      link: `https://df.tagai.fun/${world.slice(2, 10)}#pair=${id}.${pair.browser}`,
    });
  });
  router.all(["/status", "/bind", "/complete"], async (req, res) => {
    const id = String(req.query.id ?? "");
    const pair = pairs.get(id);
    const auth = req.get("authorization");
    if (
      !pair ||
      (auth !== "Bearer " + pair.agent && auth !== "Bearer " + pair.browser)
    ) {
      res.sendStatus(403);
      return;
    }
    const agent = auth === "Bearer " + pair.agent;
    if (req.path === "/bind" && req.method === "POST" && !agent) {
      const { delegate, signature, grantUntil, funding } = req.body ?? {};
      const now = Math.floor(Date.now() / 1000);
      if (
        typeof delegate !== "string" ||
        !isAddress(delegate) ||
        delegate === zeroAddress ||
        delegate.toLowerCase() === pair.player ||
        !isHex(signature) ||
        signature.length !== 132 ||
        !Number.isSafeInteger(grantUntil) ||
        // 0 表示代理绑定不过期。旧的 1 到 7 天授权仍接受，避免配对签名对不上。
        (grantUntil !== 0 &&
          (grantUntil <= now || grantUntil > now + 604800)) ||
        typeof funding !== "string" ||
        !/^\d{1,17}$/.test(funding) ||
        BigInt(funding) > 10000000000000000n
      ) {
        res.sendStatus(400);
        return;
      }
      const message = [
        "DF Browser v1",
        56,
        world,
        pair.player,
        id,
        delegate.toLowerCase(),
        grantUntil,
        funding,
      ].join("\n");
      const valid = await verifyMessage({
        address: delegate,
        message,
        signature,
      }).catch(() => false);
      if (!valid || pair.delegate || pair.expires <= Date.now()) {
        res.sendStatus(409);
        return;
      }
      Object.assign(pair, { delegate, signature, grantUntil, funding });
    } else if (req.path === "/complete" && req.method === "POST" && agent) {
      const tx = req.body?.transaction;
      if (
        !pair.delegate ||
        !isHex(tx) ||
        tx.length !== 66 ||
        (pair.transaction && pair.transaction !== tx)
      ) {
        res.sendStatus(409);
        return;
      }
      pair.transaction = tx;
    } else if (req.path !== "/status" || req.method !== "GET") {
      res.sendStatus(403);
      return;
    }
    const {
      player,
      expires,
      delegate,
      signature,
      grantUntil,
      funding,
      transaction,
    } = pair;
    res.json({
      world,
      player,
      expires,
      delegate,
      signature,
      grantUntil,
      funding,
      transaction,
    });
  });
  return router;
}
