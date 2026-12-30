// Both MUD and viem use global fetch. Only intercept our private URL so that
// transport errors/logs show neither provider's API key. No extra listening port.
const alias = "https://indexer-rpc.invalid/";
const retryAfterMs = 60 * 60 * 1000;

async function monthlyLimit(response) {
  if (response.status !== 429 && !response.ok) return false;
  // NodeReal can return HTTP 429 or a JSON-RPC error with HTTP 200.
  // Avoid decoding the (potentially large) result of a successful getLogs.
  const reader = response.clone().body?.getReader();
  if (!reader) return false;
  let prefix = "";
  const decoder = new TextDecoder();
  try {
    while (prefix.length < 4096) {
      const { done, value } = await reader.read();
      if (done) break;
      prefix += decoder.decode(value.subarray(0, 4096), { stream: true });
      if (/"result"\s*:/.test(prefix)) return false;
      if (/monthly quota limit/i.test(prefix)) return true;
    }
    return false;
  } finally {
    void reader.cancel().catch(() => {});
  }
}

export function installRpc(env, transport, now = Date.now) {
  const primary = env.RPC_HTTP_URL;
  const backup = env.RPC_HTTP_FALLBACK_URL;
  if (!primary) return transport;
  if (backup && env.RPC_WS_URL)
    throw new Error("Unset RPC_WS_URL to use HTTP quota failover");
  if (
    backup &&
    (backup === primary ||
      !/^https:\/\/bsc-mainnet\.infura\.io\/v3\/[a-z0-9_-]+$/i.test(backup))
  )
    throw new Error(
      "Check RPC_HTTP_FALLBACK_URL (expected a distinct Infura BSC mainnet HTTPS endpoint)",
    );
  let retryAt = 0;
  let checking = false;
  env.RPC_HTTP_URL = alias;
  delete env.RPC_HTTP_FALLBACK_URL;
  return async (input, init) => {
    if (input !== alias) return transport(input, init);
    const request = async (url) => {
      try {
        return await transport(url, { ...init, redirect: "error" });
      } catch {
        if (init?.signal?.aborted) throw init.signal.reason;
        throw new Error("Indexer RPC network error");
      }
    };
    if (!backup) return request(primary);
    if (now() < retryAt || checking) return request(backup);
    const probe = retryAt !== 0;
    if (probe) checking = true;
    try {
      const response = await request(primary);
      if (!(await monthlyLimit(response))) {
        if (probe && response.ok) {
          retryAt = 0;
          console.warn("[rpc] primary available again");
        }
        return response;
      }
      if (now() >= retryAt)
        console.warn("[rpc] monthly quota exhausted; using Infura for 1 hour");
      retryAt = now() + retryAfterMs;
      void response.body?.cancel().catch(() => {});
      return request(backup);
    } finally {
      if (probe) checking = false;
    }
  };
}
