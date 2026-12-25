/** 旧版曾把明文私钥写进 localStorage。这些钱包已停用，启动时清掉残留。 */
export function clearLegacyWallets() {
  try {
    const stale = Object.keys(localStorage).filter(
      (key) =>
        key === "mud:burnerWallet" ||
        key === "KNOWN_ADDRESSES" ||
        key.startsWith("skey-"),
    );
    for (const key of stale) localStorage.removeItem(key);
  } catch {
    // 浏览器禁用 localStorage 时没有残留可清，不影响进入游戏。
  }
}
