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
import { bsc } from "viem/chains";
import { t } from "@frontend/i18n/locale";

const transport = http(
  import.meta.env.VITE_DEFAULT_RPC || "https://bsc.publicnode.com",
);
export const chain = createPublicClient({ chain: bsc, transport });
export const wallet = createWalletClient({ chain: bsc, transport });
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
const keyId = (s: Scope) => [56, s.world, s.player].join(":").toLowerCase();
const database = () =>
  openDB("df-browser-wallet", 1, {
    upgrade(db) {
      db.createObjectStore("keys");
    },
  });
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
export async function localAccount(
  scope: Scope,
  password: string,
  create = false,
) {
  const stored = await loadKey(scope);
  const salt = stored?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const key = await derive(password, salt);
  const additionalData = new TextEncoder().encode(keyId(scope));
  if (stored) {
    const raw = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: new Uint8Array(stored.iv), additionalData },
      key,
      stored.ciphertext,
    );
    const account = privateKeyToAccount(new TextDecoder().decode(raw) as Hex);
    if (account.address !== stored.delegate) throw Error(t("代理地址不匹配"));
    return account;
  }
  if (!create || password.length < 10)
    throw Error(t("请设置至少 10 位的本地密码"));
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
  return account;
}

export async function grantState(scope: Scope, delegate: Address) {
  if ((await chain.getChainId()) !== bsc.id) throw Error(t("游戏世界不匹配"));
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
  return active;
}
export function switchSession(next?: Session) {
  active = next;
  announce(next ? t("浏览器已授权") : t("Agent 操作模式"));
}
export function matches(scope: Scope, other: Scope) {
  return keyId(scope) === keyId(other);
}
