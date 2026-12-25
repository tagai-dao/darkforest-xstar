import { orderRelay } from "./local-orders";
import { tagaiPlayerName } from "../src/Backend/BrowserWallet/tagaiPlayerName";
import type { Plugin } from "vite";
import { createReadStream, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { homedir } from "node:os";
import { randomBytes, createHash } from "node:crypto";

const roundsCatalog = JSON.parse(
  readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      "../../contracts/rounds.json",
    ),
    "utf8",
  ),
) as Record<string, { address: string }[]>;

function roundSlug(value: string) {
  return value.toLowerCase().replace(/^0x/, "").slice(0, 8);
}

function knownLocalSlugs(liveWorld?: string) {
  const slugs = new Set<string>();
  if (liveWorld) slugs.add(roundSlug(liveWorld));
  for (const round of roundsCatalog[process.env.VITE_CHAIN_ID || "31337"] ?? [])
    slugs.add(roundSlug(round.address));
  return slugs;
}

function requestedRoundSlug(path: string) {
  const redpill = path.match(
    /^\/redpill\/((?:0x)?[0-9a-f]{8}|(?:0x)?[0-9a-f]{40})\/?$/i,
  );
  const direct = path.match(/^\/((?:0x)?[0-9a-f]{8}|(?:0x)?[0-9a-f]{40})\/?$/i);
  const raw = redpill?.[1] || direct?.[1];
  return raw ? roundSlug(raw) : undefined;
}

const tagaiApi = "https://bsc-api.tagai.fun";
const walletPattern = /^0x[0-9a-f]{40}$/i;

async function tagaiProfileForAddress(address: string, accountId?: string) {
  const profile = async (path: string, params: Record<string, string>) => {
    const response = await fetch(
      tagaiApi + path + "?" + new URLSearchParams(params),
      {
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!response.ok) throw Error();
    const payload = await response.json();
    return payload.data ?? payload;
  };
  const matched = await profile("/user/checkEthUsed", { ethAddr: address });
  if (
    !matched?.twitterId ||
    matched.ethAddr?.toLowerCase() !== address.toLowerCase()
  )
    throw Error();
  const user = await profile("/user/getUserProfile", {
    twitterId: String(matched.twitterId),
  });
  if (
    (accountId !== undefined && String(user.accountId) !== accountId) ||
    String(user.twitterId) !== String(matched.twitterId) ||
    Number(user.isDel) !== 0 ||
    user.ethAddr?.toLowerCase() !== address.toLowerCase() ||
    !["0", "1"].includes(String(user.walletType))
  )
    throw Error();
  // TagAI 资料里头像字段是 profile，通常是 Twitter 头像地址。
  const picture = [
    user.profile,
    user.avatar,
    user.twitterAvatar,
    user.profileImage,
  ].find((value) => typeof value === "string" && value.startsWith("https://"));
  return {
    walletType: String(user.walletType) === "1" ? "privy" : "injected",
    playerName: tagaiPlayerName(
      address,
      user.twitterUsername,
      user.twitterName,
    ),
    ...(picture ? { avatar: picture } : {}),
  };
}

export function localTagAI(): Plugin {
  const random = () => randomBytes(32).toString("hex");
  const attempts = new Map<string, { verifier: string; expires: number }>();
  return {
    name: "local-tagai",
    apply: "serve",
    configureServer(server) {
      const instance = createHash("sha256")
        .update(server.config.root + ":" + (server.config.server.port ?? 3000))
        .digest("hex");
      server.middlewares.use(
        orderRelay(
          join(homedir(), ".darkforest", "agent-pairings", instance + ".json"),
        ),
      );
      server.middlewares.use(async (req, res, next) => {
        const path = req.url?.split("?")[0] || "";
        const world = process.env.VITE_LOCAL_WORLD;
        const slug = world?.toLowerCase().replace(/^0x/, "").slice(0, 8);
        const known = knownLocalSlugs(world);
        const requested = requestedRoundSlug(path);
        const localGamePath =
          !!slug &&
          (/^\/redpill(\/.*)?$/i.test(path) ||
            /^\/(?:0x)?[0-9a-f]{8}\/?$/i.test(path) ||
            /^\/(?:0x)?[0-9a-f]{40}\/?$/i.test(path));
        // 已知旧局留在自己的短路径；无法识别的游戏链接仍回到当前局。
        if (world && slug && localGamePath) {
          const target = requested && known.has(requested) ? requested : slug;
          if (path.replace(/\/$/, "").toLowerCase() !== "/" + target) {
            res.writeHead(302, {
              Location: "/" + target,
              "Cache-Control": "no-store",
            });
            return res.end();
          }
        }
        if (path.startsWith("/zk/bls12-381/") && process.env.DF_BLS_ASSETS) {
          const name = path.slice(path.lastIndexOf("/") + 1);
          if (
            !/^(snarkjs\.mjs|(init|move|biomebase|reveal)\.(wasm|zkey(\.[01])?))$/.test(
              name,
            )
          )
            return next();
          res.setHeader(
            "Content-Type",
            name.endsWith(".mjs")
              ? "text/javascript"
              : "application/octet-stream",
          );
          return createReadStream(join(process.env.DF_BLS_ASSETS, name))
            .on("error", () => {
              res.statusCode = 404;
              res.end();
            })
            .pipe(res);
        }
        if (path === "/tagclaw/desktop/callback") {
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          return res.end(`<!doctype html><meta charset=utf-8><p>正在验证 TagAI 账号…</p><a href="/" hidden>返回游戏</a><script>
          const params = new URLSearchParams(location.hash.slice(1));
          history.replaceState(null,"",location.pathname);
          if(params.get("state")!==sessionStorage.getItem("df.login")) document.querySelector("p").textContent="登录请求不匹配";
          else fetch("/df-auth/exchange",{method:"POST",body:params}).then(async r=>{
            if(!r.ok)throw Error(await r.text());
            sessionStorage.removeItem("df.login");
            sessionStorage.setItem("df.tagai",JSON.stringify(await r.json()));
            location.replace("/");
          }).catch(e=>{
            document.querySelector("p").textContent=e.message;
            document.querySelector("a").hidden=false;
          });
        </script>`);
        }
        if (!path.startsWith("/df-auth/")) return next();
        res.setHeader("Cache-Control", "no-store");
        const port = server.config.server.port;
        if (
          req.method !== "POST" ||
          req.headers.origin !== "http://127.0.0.1:" + port ||
          req.headers.host !== "127.0.0.1:" + port
        ) {
          res.statusCode = 403;
          return res.end("请从本机游戏页面登录");
        }
        try {
          if (path === "/df-auth/start") {
            for (const [key, item] of attempts)
              if (item.expires < Date.now()) attempts.delete(key);
            const state = random(),
              verifier = random();
            attempts.set(state, {
              verifier,
              expires: Date.now() + 300000,
            });
            const challenge = createHash("sha256")
              .update(verifier)
              .digest("hex");
            return res.end(
              JSON.stringify({
                studio_port: String(port),
                studio_state: state,
                studio_challenge: challenge,
              }),
            );
          }
          let body = "";
          for await (const part of req) {
            body += part;
            if (body.length > 2048) throw Error();
          }
          const params = new URLSearchParams(body);
          if (path === "/df-auth/wallet-type") {
            const address = params.get("address") || "";
            if (!walletPattern.test(address)) throw Error();
            return res.end(
              JSON.stringify(await tagaiProfileForAddress(address)),
            );
          }
          if (path !== "/df-auth/exchange") return next();
          const state = params.get("state") || "";
          const code = params.get("code") || "";
          const attempt = attempts.get(state);
          attempts.delete(state);
          if (
            !attempt ||
            attempt.expires < Date.now() ||
            !/^[a-f0-9]{64}$/.test(code)
          )
            throw Error();
          const response = await fetch(
            "https://bsc-api.tagai.fun/tagclaw/desktop/exchange",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              redirect: "error",
              signal: AbortSignal.timeout(20000),
              body: JSON.stringify({ code, verifier: attempt.verifier }),
            },
          );
          if (!response.ok) throw Error();
          const result = await response.json();
          const { account, expiresAt } = result.data ?? result;
          if (
            !account?.id ||
            !(expiresAt > Date.now()) ||
            !/^0x[0-9a-f]{40}$/i.test(account.walletAddress)
          )
            throw Error();
          const profile = await tagaiProfileForAddress(
            account.walletAddress,
            String(account.id),
          );
          res.end(
            JSON.stringify({
              name: account.name,
              address: account.walletAddress,
              expiresAt,
              ...profile,
            }),
          );
        } catch {
          res.statusCode = 400;
          res.end("TagAI 登录验证失败，请确认已绑定钱包并返回游戏重试。");
        }
      });
    },
  };
}
