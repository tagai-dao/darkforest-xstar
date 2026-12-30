import { tagaiPlayerName } from "../src/Backend/BrowserWallet/tagaiPlayerName";
const tagaiApi = "https://bsc-api.tagai.fun";
// Older Pages runtimes reject redirect: "error" before sending the request.
// Manual mode leaves redirects to the non-2xx checks below.
export const walletPattern = /^0x[0-9a-f]{40}$/i;

export class TagAILoginError extends Error {
  constructor(readonly status: 401 | 422 | 429) {
    super("TagAI login rejected");
  }
}

export async function tagaiProfileForAddress(
  address: string,
  accountId?: string,
) {
  const profile = async (path: string, params: Record<string, string>) => {
    const response = await fetch(
      tagaiApi + path + "?" + new URLSearchParams(params),
      {
        redirect: "manual",
        signal: AbortSignal.timeout(10000),
      },
    );
    if (response.status === 429) throw new TagAILoginError(429);
    if (!response.ok) throw Error();
    const payload = await response.json();
    return payload.data ?? payload;
  };
  const matched = await profile("/user/checkEthUsed", { ethAddr: address });
  if (
    !matched?.twitterId ||
    matched.ethAddr?.toLowerCase() !== address.toLowerCase()
  )
    throw new TagAILoginError(422);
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
    throw new TagAILoginError(422);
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

export async function exchangeTagAI(code: string, verifier: string) {
  const response = await fetch(
    "https://bsc-api.tagai.fun/tagclaw/desktop/exchange",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      redirect: "manual",
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({ code, verifier }),
    },
  );
  if (response.status === 401 || response.status === 429)
    throw new TagAILoginError(response.status);
  if (!response.ok) throw Error();
  const result = await response.json();
  const { account, expiresAt } = result.data ?? result;
  if (!account?.id || !(expiresAt > Date.now())) throw Error();
  if (!walletPattern.test(account.walletAddress))
    throw new TagAILoginError(422);
  const profile = await tagaiProfileForAddress(
    account.walletAddress,
    String(account.id),
  );
  return {
    name: account.name,
    address: account.walletAddress,
    expiresAt,
    ...profile,
  };
}
