import { toHex, sha256, stringToHex, isAddress, zeroAddress } from "viem";

const gameOrigin = "https://df.tagai.fun";
const pendingKey = "df.webLogin";
const randomHex = () =>
  toHex(crypto.getRandomValues(new Uint8Array(32))).slice(2);

export function webLoginParams() {
  if (location.origin !== gameOrigin)
    throw Error("请从 Dark Forest 正式站登录");
  const state = randomHex();
  const verifier = randomHex();
  sessionStorage.setItem(
    pendingKey,
    JSON.stringify({
      state,
      verifier,
      expires: Date.now() + 300000,
      returnPath: location.pathname,
    }),
  );
  return {
    df_web: "1",
    studio_state: state,
    studio_challenge: sha256(stringToHex(verifier)).slice(2),
  };
}

export async function completeWebLogin() {
  const params = new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, "", location.pathname);
  const saved = sessionStorage.getItem(pendingKey);
  sessionStorage.removeItem(pendingKey);
  const attempt = saved && JSON.parse(saved);
  const code = params.get("code") ?? "";
  if (
    location.origin !== gameOrigin ||
    !attempt ||
    !(attempt.expires > Date.now()) ||
    !/^[a-f0-9]{64}$/.test(attempt.verifier) ||
    params.get("state") !== attempt.state ||
    !/^[a-f0-9]{64}$/.test(code)
  )
    throw Error("登录请求已过期或不匹配，请返回首页重试。");
  const response = await fetch("/df-auth/exchange", {
    method: "POST",
    redirect: "error",
    body: new URLSearchParams({ code, verifier: attempt.verifier }),
  });
  if (!response.ok) throw Error("TagAI 登录验证失败，请返回首页重试。");
  const user = await response.json();
  if (
    !isAddress(user?.address) ||
    user.address === zeroAddress ||
    !(user.expiresAt > Date.now()) ||
    !user.playerName ||
    !["privy", "injected"].includes(user.walletType)
  )
    throw Error("TagAI 登录信息无效");
  sessionStorage.setItem("df.tagai", JSON.stringify(user));
  const target = new URL(attempt.returnPath, gameOrigin);
  location.replace(target.origin === gameOrigin ? target.href : gameOrigin);
}
