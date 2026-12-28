function publicName(value: unknown) {
  if (typeof value !== "string") return;
  const name = value.trim().replace(/^@/, "");
  if (name && !/[@\p{Cc}\p{Cf}]/u.test(name)) return name;
}

/** 首页只显示名字，兼容已保存的带钱包后缀的注册名。 */
export function tagaiMenuName(user: {
  address: string;
  playerName?: string;
  name?: string;
}) {
  const suffix = user.address.slice(2, 14).toLowerCase();
  for (const value of [user.playerName, user.name]) {
    const name = publicName(value);
    if (!name || name.toLowerCase() === `df${suffix}`) continue;
    const label = name
      .replace(new RegExp(` · ${suffix}$`, "i"), "")
      .replace(/0x(?:[\da-f]{40}|[\da-f]{4,8}(?:…|\.{3})[\da-f]{4,8})/gi, "")
      .replace(/\s*·\s*$/, "")
      .trim();
    if (label) return label;
  }
  return "TagAI";
}

export function tagaiPlayerName(
  address: string,
  twitterUsername: unknown,
  twitterName: unknown,
) {
  const username = publicName(twitterUsername);
  if (username && Array.from(username).length <= 128) return username;
  // TagAI may store an email address as twitter_username. Never publish it on-chain.
  const displayName = publicName(twitterName);
  const suffix = address.slice(2, 14).toLowerCase();
  return displayName
    ? `${Array.from(displayName).slice(0, 113).join("")} · ${suffix}`
    : `df${suffix}`;
}
