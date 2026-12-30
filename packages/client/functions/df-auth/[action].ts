import {
  exchangeTagAI,
  tagaiProfileForAddress,
  TagAILoginError,
  walletPattern,
} from "../../scripts/tagai-profile";

export async function onRequest({ request }: { request: Request }) {
  const url = new URL(request.url);
  const headers = { "Cache-Control": "no-store" };
  if (
    request.method !== "POST" ||
    url.origin !== "https://df.tagai.fun" ||
    request.headers.get("Origin") !== url.origin
  )
    return new Response(null, { status: 403, headers });
  try {
    const body = await request.text();
    if (body.length > 2048) throw Error();
    const params = new URLSearchParams(body);
    if (url.pathname === "/df-auth/wallet-type") {
      const address = params.get("address") ?? "";
      if (!walletPattern.test(address)) throw Error();
      return Response.json(await tagaiProfileForAddress(address), { headers });
    }
    if (url.pathname === "/df-auth/exchange") {
      const code = params.get("code") ?? "";
      const verifier = params.get("verifier") ?? "";
      if (!/^[a-f0-9]{64}$/.test(code) || !/^[a-f0-9]{64}$/.test(verifier))
        return new Response(null, { status: 400, headers });
      try {
        return Response.json(await exchangeTagAI(code, verifier), { headers });
      } catch (error) {
        const status = error instanceof TagAILoginError ? error.status : 502;
        return new Response(null, { status, headers });
      }
    }
    return new Response(null, { status: 404, headers });
  } catch {
    return new Response(
      "TagAI 登录验证失败，请确认已绑定钱包并返回游戏重试。",
      { status: 400, headers },
    );
  }
}
