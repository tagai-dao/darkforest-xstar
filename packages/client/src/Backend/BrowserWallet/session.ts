import { resourceToHex } from "@latticexyz/common";
import { openDB } from "idb";
import {
  createPublicClient,
  createWalletClient,
  http,
  parseAbi,
  padHex,
  sliceHex,
  getAddress,
  zeroAddress,
  type Address,
  type Hex,
} from "viem";
import {
  generatePrivateKey,
  privateKeyToAccount,
  type PrivateKeyAccount,
} from "viem/accounts";
import { bsc, foundry } from "viem/chains";
import { t } from "@frontend/i18n/locale";

const gameChain = import.meta.env.VITE_TAGAI_LOCAL === "true" ? foundry : bsc;
const transport = http(
  import.meta.env.VITE_DEFAULT_RPC || "https://bsc.publicnode.com",
);
export const chain = createPublicClient({ chain: gameChain, transport });
export const wallet = createWalletClient({ chain: gameChain, transport });
export const controlId = resourceToHex({
  type: "system",
  namespace: "df",
  name: "BrowserSession",
});
const storeAbi = parseAbi([
  "function getRecord(bytes32,bytes32[]) view returns(bytes,bytes32,bytes)",
]);
export const controlAbi = parseAbi([
  "function grants(address) view returns(address,uint64)",
  "function world() view returns(address)",
  "function revoke(address)",
]);
export const worldAbi = parseAbi([
  "function callFrom(address,bytes32,bytes) payable returns(bytes)",
]);
export type Scope = { player: Address; world: Address };
export type LocalKey = Scope & {
  delegate: Address;
  salt: Uint8Array;
  iv: Uint8Array;
  ciphertext: ArrayBuffer;
};
export type Session = Scope & { account: PrivateKeyAccount; expires: number };
const keyId = (s: Scope) =>
  [gameChain.id, s.world, s.player].join(":").toLowerCase();
const database = () =>
  openDB("df-browser-wallet", 1, {
    upgrade(db) {
      db.createObjectStore("keys");
    },
  });
export type AgentPair = {
  token: string;
  reader: string;
  expiresAt: number;
  delegate: Address;
  grantExpires: number;
};

const agentPairId = (scope: Scope) => "agent-pair:" + keyId(scope);
export async function loadAgentPair(
  scope: Scope,
): Promise<AgentPair | undefined> {
  const db = await database();
  try {
    return await db.get("keys", agentPairId(scope));
  } finally {
    db.close();
  }
}

export async function rememberAgentPair(scope: Scope, pair: AgentPair) {
  const db = await database();
  try {
    await db.put("keys", pair, agentPairId(scope));
  } finally {
    db.close();
  }
}

export async function forgetAgentPair(scope: Scope, token: string) {
  const db = await database();
  try {
    const key = agentPairId(scope);
    const tx = db.transaction("keys", "readwrite");
    const current = await tx.store.get(key);
    if (current?.token === token) await tx.store.delete(key);
    await tx.done;
  } finally {
    db.close();
  }
}

export async function loadKey(s: Scope): Promise<LocalKey | undefined> {
  const db = await database();
  try {
    return await db.get("keys", keyId(s));
  } finally {
    db.close();
  }
}
async function derive(password: string, salt: Uint8Array) {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: new Uint8Array(salt),
      iterations: 600000,
      hash: "SHA-256",
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
const unlockKeys = new WeakMap<PrivateKeyAccount, CryptoKey>();
async function decryptAccount(scope: Scope, stored: LocalKey, key: CryptoKey) {
  const raw = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: new Uint8Array(stored.iv),
      additionalData: new TextEncoder().encode(keyId(scope)),
    },
    key,
    stored.ciphertext,
  );
  const account = privateKeyToAccount(new TextDecoder().decode(raw) as Hex);
  if (account.address !== stored.delegate) throw Error(t("代理地址不匹配"));
  unlockKeys.set(account, key);
  return account;
}

export async function localAccount(
  scope: Scope,
  password: string,
  create = false,
) {
  const stored = await loadKey(scope);
  const salt = stored?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const key = await derive(password, salt);
  const additionalData = new TextEncoder().encode(keyId(scope));
  if (stored) return decryptAccount(scope, stored, key);
  if (!create || !password) throw Error(t("请设置本地密码"));
  const secret = generatePrivateKey();
  const account = privateKeyToAccount(secret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData },
    key,
    new TextEncoder().encode(secret),
  );
  const db = await database();
  try {
    await db.add(
      "keys",
      {
        world: scope.world,
        player: scope.player,
        delegate: account.address,
        iv,
        salt,
        ciphertext,
      },
      keyId(scope),
    );
  } finally {
    db.close();
  }
  unlockKeys.set(account, key);
  return account;
}

export async function grantState(scope: Scope, delegate: Address) {
  if ((await chain.getChainId()) !== gameChain.id)
    throw Error(t("游戏世界不匹配"));
  const { number: blockNumber, timestamp } = await chain.getBlock({
    blockTag: "latest",
  });
  const snapshot = {
    multicallAddress: bsc.contracts.multicall3.address,
    blockNumber,
    allowFailure: false,
  } as const;
  const record = (name: string, keys: Hex[]) =>
    ({
      address: scope.world,
      abi: storeAbi,
      functionName: "getRecord",
      args: [resourceToHex({ type: "table", namespace: "world", name }), keys],
    }) as const;
  const [[system], [delegation]] = await chain.multicall({
    ...snapshot,
    contracts: [
      record("Systems", [controlId]),
      record("UserDelegationCo", [padHex(scope.player), padHex(delegate)]),
    ],
  });
  const control = getAddress(sliceHex(system, 0, 20));
  if (control === zeroAddress) throw Error(t("此游戏世界尚未启用浏览器授权"));
  const [world, [device, expiry]] = await chain.multicall({
    ...snapshot,
    contracts: [
      { address: control, abi: controlAbi, functionName: "world" },
      {
        address: control,
        abi: controlAbi,
        functionName: "grants",
        args: [scope.player],
      },
    ],
  });
  if (world.toLowerCase() !== scope.world.toLowerCase())
    throw Error(t("游戏世界不匹配"));
  const authorized =
    delegation === controlId &&
    device.toLowerCase() === delegate.toLowerCase() &&
    expiry > timestamp;
  return {
    control,
    authorized,
    expires: Number(expiry),
    balance: await chain.getBalance({ address: delegate, blockNumber }),
  };
}

let active: Session | undefined;
let proxyPaused = false;
let notice = "";
const listeners = new Set<() => void>();
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function announce(message: string) {
  notice = message;
  for (const fn of listeners) fn();
}
export function getNotice() {
  return notice;
}
export function session() {
  return proxyPaused ? undefined : active;
}
export function unlockedSession() {
  return active;
}
export function isProxyPaused() {
  return proxyPaused;
}
export function setProxyPaused(paused: boolean) {
  if (!active || proxyPaused === paused) return;
  proxyPaused = paused;
  announce(paused ? t("代理钱包已暂停") : t("浏览器已授权"));
}
export function switchSession(next?: Session) {
  active = next;
  proxyPaused = false;
  announce(next ? t("浏览器已授权") : t("Agent 操作模式"));
}
export function matches(scope: Scope, other: Scope) {
  return keyId(scope) === keyId(other);
}

// Agent mode is represented by the absence of a remembered unlock key.
// Never persist a password or a plaintext signing key.
const modeId = (scope: Scope) => "mode:" + keyId(scope);
type Remembered = { key: CryptoKey; expires: number; delegate: Address };
export async function rememberBrowser(s: Session) {
  const key = unlockKeys.get(s.account);
  if (!key || key.extractable) throw Error(t("请重新解锁"));
  const db = await database();
  try {
    await db.put(
      "keys",
      { key, expires: s.expires, delegate: s.account.address },
      modeId(s),
    );
  } finally {
    db.close();
  }
}
export async function forgetBrowser(scope: Scope) {
  const db = await database();
  try {
    await db.delete("keys", modeId(scope));
  } finally {
    db.close();
  }
}
export async function restoreBrowser(
  scope: Scope,
): Promise<Session | undefined> {
  const db = await database();
  let saved: Remembered | undefined;
  try {
    saved = await db.get("keys", modeId(scope));
  } finally {
    db.close();
  }
  if (!saved) return;
  const local = await loadKey(scope);
  if (
    !local ||
    local.delegate !== saved.delegate ||
    (gameChain.id !== foundry.id && saved.expires <= Date.now() / 1000)
  ) {
    await forgetBrowser(scope);
    return;
  }
  const state = await grantState(scope, local.delegate);
  if (!state.authorized || state.expires !== saved.expires) {
    await forgetBrowser(scope);
    return;
  }
  const account = await decryptAccount(scope, local, saved.key);
  return { ...scope, account, expires: state.expires };
}
