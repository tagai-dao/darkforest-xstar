import type { Connect } from "vite";
import { randomBytes } from "node:crypto";
import type { ServerResponse } from "node:http";

export function orderRelay(): Connect.NextHandleFunction {
  const devices = new Map<
    string,
    {
      reader: string;
      seen: number;
      pending?: {
        id: string;
        order: unknown;
        response: ServerResponse;
        issued: boolean;
      };
    }
  >();
  const nonce = () => randomBytes(32).toString("hex");
  return async (req, res, next) => {
    if (req.url !== "/df-order") return next();
    res.setHeader("Cache-Control", "no-store");
    const host = req.headers.host;
    const browser = req.headers.origin === "http://" + host;
    if (
      !host?.startsWith("127.0.0.1:") ||
      req.method !== "POST" ||
      (!browser && req.headers.origin)
    ) {
      res.statusCode = 403;
      return res.end();
    }
    try {
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 32768) throw Error();
      }
      const body = JSON.parse(raw);
      const key = req.headers.authorization?.slice(7) ?? "";
      if (browser && body.op === "pair") {
        const reader = nonce(),
          token = nonce();
        devices.set(token, { reader, seen: Date.now() });
        return res.end(JSON.stringify({ token, reader }));
      }
      const device = devices.get(key);
      if (!device) throw Error();
      if (browser && device.reader === body.reader) {
        device.seen = Date.now();
        const pending = device.pending;
        if (body.op === "close") {
          devices.delete(key);
          pending?.response.end(JSON.stringify({ error: "已撤销配对" }));
        } else if (body.op === "finish" && pending && pending.id === body.id) {
          pending.response.end(JSON.stringify(body.result));
          device.pending = undefined;
        } else if (body.op === "next" && pending && !pending.issued) {
          pending.issued = true;
          return res.end(
            JSON.stringify({ id: pending.id, order: pending.order }),
          );
        }
        return res.end("{}");
      }
      if (
        browser ||
        device.pending ||
        Date.now() - device.seen > 15000 ||
        !body.call
      )
        throw Error();
      const id = nonce();
      device.pending = { id, order: body, response: res, issued: false };
      res.on("close", () => {
        if (device.pending?.id === id) device.pending = undefined;
      });
    } catch {
      res.statusCode = 409;
      res.end(JSON.stringify({ error: "检查配对、在线状态和当前交易" }));
    }
  };
}
