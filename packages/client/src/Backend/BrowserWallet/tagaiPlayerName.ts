function publicName(value: unknown) {
  if (typeof value !== "string") return;
  const name = value.trim().replace(/^@/, "");
  if (name && !/[@\p{Cc}\p{Cf}]/u.test(name)) return name;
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
