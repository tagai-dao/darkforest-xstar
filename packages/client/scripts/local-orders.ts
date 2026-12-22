import type { Connect } from "vite";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { dirname } from "node:path";

const onlineForMs = 15_000;
const maxPairMs = 7 * 24 * 60 * 60 * 1000;
const nonce = () => randomBytes(32).toString("hex");
const digest = (key: string) => createHash("sha256").update(key).digest("hex");
const address = /^0x[0-9a-f]{40}$/i;

type PairRegistration = {
  readerDigest: string;
  player: string;
  world: string;
  expiresAt: number;
};
type Pending = {
  id: string;
  order: unknown;
  response: ServerResponse;
  issued: boolean;
};
type LiveDevice = {
  lease: string;
  seen: number;
  pending?: Pending;
};

export function orderRelay(storeFile: string): Connect.NextHandleFunction {
  let saved = new Map<string, PairRegistration>();
  try {
    for (const [key, registration] of JSON.parse(
      readFileSync(storeFile, "utf8"),
    ) as Array<[string, PairRegistration]>) {
      if (registration.expiresAt > Date.now()) saved.set(key, registration);
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const live = new Map<string, LiveDevice>();
  const closedLeases = new Map<string, Set<string>>();
  function persist(next: Map<string, PairRegistration>) {
    mkdirSync(dirname(storeFile), { recursive: true, mode: 0o700 });
    const temporary = storeFile + ".tmp";
    writeFileSync(temporary, JSON.stringify([...next]), { mode: 0o600 });
    renameSync(temporary, storeFile);
    saved = next;
  }
  function disconnect(key: string, error: string) {
    const current = live.get(key);
    live.delete(key);
    current?.pending?.response.end(JSON.stringify({ error }));
  }
  return async (req, res, next) => {
    if (req.url !== "/df-order") return next();
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    const reply = (status: number, body: object) => {
      res.statusCode = status;
      res.end(JSON.stringify(body));
    };
    const host = req.headers.host;
    const browser = req.headers.origin === "http://" + host;
    if (
      !host?.startsWith("127.0.0.1:") ||
      req.method !== "POST" ||
      (!browser && req.headers.origin)
    ) {
      return reply(403, { error: "无效的本机连接" });
    }
    try {
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 32768) throw Error();
      }
      const body = JSON.parse(raw);
      const now = Date.now();
      const token = req.headers.authorization?.slice(7) ?? "";
      const key = digest(token);
      if (browser && body.op === "pair") {
        if (
          body.chainId !== 31337 ||
          !address.test(body.player) ||
          !address.test(body.world) ||
          !Number.isSafeInteger(body.expiresAt) ||
          body.expiresAt <= now ||
          body.expiresAt > now + maxPairMs
        )
          throw Error("本机配对范围或有效期无效");

        const reader = nonce();
        const newToken = nonce();
        const player = body.player.toLowerCase();
        const world = body.world.toLowerCase();
        const updated = new Map(saved);
        const replaced: string[] = [];
        for (const [id, registration] of saved) {
          if (
            registration.expiresAt <= now ||
            (registration.player === player && registration.world === world)
          ) {
            updated.delete(id);
            replaced.push(id);
          }
        }
        updated.set(digest(newToken), {
          readerDigest: digest(reader),
          player,
          world,
          expiresAt: body.expiresAt,
        });
        persist(updated);
        for (const id of replaced) {
          closedLeases.delete(id);
          disconnect(id, "配对已失效");
        }
        return reply(200, {
          token: newToken,
          reader,
          expiresAt: body.expiresAt,
        });
      }

      const registration = saved.get(key);
      if (!registration || registration.expiresAt <= now) {
        closedLeases.delete(key);
        disconnect(key, "配对已过期或撤销");
        return reply(410, { error: "配对已过期或撤销" });
      }
      let device = live.get(key);
      if (device && now - device.seen > onlineForMs) {
        disconnect(key, "游戏页面已离线，请先核对链上记录");
        device = undefined;
      }
      if (browser) {
        if (
          typeof body.reader !== "string" ||
          digest(body.reader) !== registration.readerDigest
        )
          return reply(403, { error: "无效的浏览器连接" });
        if (body.op === "close") {
          const updated = new Map(saved);
          updated.delete(key);
          persist(updated);
          closedLeases.delete(key);
          disconnect(key, "已撤销配对");
          return reply(200, {});
        }
        if (
          typeof body.lease !== "string" ||
          body.lease.length > 64 ||
          body.lease.length === 0
        )
          return reply(400, { error: "无效的浏览器连接" });
        if (body.op === "disconnect") {
          const closed = closedLeases.get(key) ?? new Set<string>();
          closed.add(body.lease);
          closedLeases.set(key, closed);
          if (device && device.lease === body.lease)
            disconnect(key, "游戏页面已离线，请先核对链上记录");
        } else if (body.op === "next") {
          if (closedLeases.get(key)?.has(body.lease))
            return reply(409, { error: "此游戏页面已断开连接" });
          if (device && body.lease !== device.lease)
            return reply(409, { error: "另一游戏页面已连接" });
          if (!device) {
            device = { lease: body.lease, seen: now };
            live.set(key, device);
          }
          device.seen = now;
          if (device.pending && !device.pending.issued) {
            device.pending.issued = true;
            return reply(200, {
              id: device.pending.id,
              order: device.pending.order,
            });
          }
        } else if (
          body.op === "ping" &&
          device &&
          device.lease === body.lease
        ) {
          device.seen = now;
        } else if (
          body.op === "finish" &&
          device &&
          body.lease === device.lease
        ) {
          device.seen = now;
          const pending = device.pending;
          if (pending && pending.id === body.id) {
            pending.response.end(JSON.stringify(body.result));
            device.pending = undefined;
          }
        }
        return reply(200, {});
      }

      if (!device)
        return reply(409, {
          error: "游戏页面未连接，打开游戏后可使用现有凭证",
        });
      if (
        !body.call ||
        body.chainId !== 31337 ||
        body.world?.toLowerCase() !== registration.world ||
        body.player?.toLowerCase() !== registration.player
      )
        return reply(403, { error: "本机配对的账号或 World 不匹配" });
      if (device.pending) return reply(409, { error: "有待确认交易" });
      const id = nonce();
      device.pending = { id, order: body, response: res, issued: false };
      const connected = device;
      res.on("close", () => {
        if (connected.pending?.id === id) connected.pending = undefined;
      });
    } catch (error) {
      reply(409, {
        error:
          error instanceof Error && error.message === "本机配对范围或有效期无效"
            ? error.message
            : "本机配对请求未完成",
      });
    }
  };
}
