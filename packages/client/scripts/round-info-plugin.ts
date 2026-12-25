import type { Plugin } from "vite";

import { localRoundInfo, productionRoundInfo } from "./round-info.mjs";

/** 开发服务器始终给出当前局的 round.json，避免 Agent 读到页面 HTML。 */
export function roundInfoPlugin(): Plugin {
  return {
    name: "round-info",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split("?")[0] || "";
        if (path !== "/round.json") return next();
        const host = req.headers.host || "127.0.0.1";
        const origin = `http://${host}`;
        const info = process.env.VITE_LOCAL_WORLD
          ? localRoundInfo(origin)
          : productionRoundInfo(origin);
        res.statusCode = 200;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        res.end(JSON.stringify(info, null, 2) + "\n");
      });
    },
  };
}
