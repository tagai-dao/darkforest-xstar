import { resourceToHex } from "@latticexyz/common";
import { openDB } from "idb";
import {
  createPublicClient,
  createWalletClient,
  encodeFunctionData,
  parseAbi,
  padHex,
  parseEther,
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
import { rpcTransport } from "@mud/rpcEndpoint";

const gameChain = import.meta.env.VITE_TAGAI_LOCAL === "true" ? foundry : bsc;
const transport = rpcTransport(
  gameChain.id,
  import.meta.env.VITE_DEFAULT_RPC || "https://bsc.publicnode.com",
);
export const chain = createPublicClient({ chain: gameChain, transport });
export const wallet = createWalletClient({ chain: gameChain, transport });
const playerTable = resourceToHex({
  type: "table",
  namespace: "df",
  name: "Player",
});
const storeAbi = parseAbi([
  "function getRecord(bytes32,bytes32[]) view returns(bytes,bytes32,bytes)",
]);
const burnerAbi = parseAbi([
  "function df__authorizeBurnerFor(address)",
  "function df__changeBurnerWallet(address)",
  "error GameAlreadyEnded()",
]);
type MainSender = {
  send: (to: Address, data: Hex, value?: bigint) => Promise<unknown>;
};
export const worldAbi = parseAbi([
  "function callFrom(address,bytes32,bytes) payable returns(bytes)",
]);
export type Scope = { player: Address; world: Address };
export type LocalKey = {
  player: Address;
  world?: Address;
  delegate: Address;
  salt: Uint8Array;
  iv: Uint8Array;
  ciphertext: ArrayBuffer;
  aad?: string;
};
export type Session = Scope & { account: PrivateKeyAccount; expires: number };
const keyId = (s: Scope) =>
  [gameChain.id, s.world, s.player].join(":").toLowerCase();
/*
 * 代理私钥的存放规则：
 * - proxyKeyId   当前代理，新局默认用它
 * - archiveId    换下来的旧代理，之前绑定它的局还要靠它签名
 * - draftId      正在更换、还没上链的新代理地址，中途失败可以接着用
 */
const proxyKeyId = (player: Address) =>
  [gameChain.id, player].join(":").toLowerCase();
const archivePrefix = (player: Address) =>
  "archive:" + proxyKeyId(player) + ":";
const archiveId = (player: Address, delegate: Address) =>
  archivePrefix(player) + delegate.toLowerCase();
const draftId = (player: Address) => "draft:" + proxyKeyId(player);
// 更早的版本按 链:World:玩家 保存。
const legacyProxyKey = (id: string, player: Address) => {
  const parts = id.toLowerCase().split(":");
  return (
    parts.length === 3 &&
    parts[0] === String(gameChain.id) &&
    parts[2] === player.toLowerCase()
  );
};
const database = () =>
  openDB("df-browser-wallet", 2, {
    async upgrade(db, oldVersion, _newVersion, tx) {
      if (oldVersion < 1) {
        db.createObjectStore("keys");
        return;
      }
      // 旧的免密记录按 World 保存且没有期限，升级时清掉，重新输入一次密码即可。
      const store = tx.objectStore("keys");
      for (const id of await store.getAllKeys())
        if (typeof id === "string" && id.startsWith("mode:"))
          await store.delete(id);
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

/** 该玩家在这个浏览器里的全部代理私钥。第一把是当前代理。 */
export async function listKeys(player: Address): Promise<LocalKey[]> {
  const db = await database();
  try {
    const found: LocalKey[] = [];
    const add = (record: LocalKey | undefined, aad: string) => {
      if (record && !found.some((key) => key.delegate === record.delegate))
        found.push({ ...record, aad: record.aad ?? aad });
    };
    const current = proxyKeyId(player);
    add(await db.get("keys", current), current);
    for (const id of await db.getAllKeys("keys")) {
      if (typeof id !== "string") continue;
      if (legacyProxyKey(id, player))
        add(await db.get("keys", id), id.toLowerCase());
      else if (id.startsWith(archivePrefix(player)))
        add(await db.get("keys", id), current);
    }
    return found;
  } finally {
    db.close();
  }
}

export async function loadKeyByAddress(player: Address, delegate: Address) {
  const target = delegate.toLowerCase();
  return (await listKeys(player)).find(
    (key) => key.delegate.toLowerCase() === target,
  );
}

/**
 * 取这一局该用的私钥。换过代理后，旧局仍绑定旧地址，所以以链上 burner 为准。
 * 没有注册、已撤销或绑定的不是本机代理时，用当前代理。
 */
export async function loadKey(s: Scope): Promise<LocalKey | undefined> {
  const keys = await listKeys(s.player);
  if (keys.length <= 1) return keys[0];
  const burner = (await readBurner(s)).toLowerCase();
  const bound = keys.find((key) => key.delegate.toLowerCase() === burner);
  if (!bound) return keys[0];
  // 上次换绑已经上链，但页面在收尾前关闭了，这里补上。
  await adoptReplacement(s.player, bound.delegate);
  return bound;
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
async function decryptAccount(stored: LocalKey, key: CryptoKey) {
  const raw = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: new Uint8Array(stored.iv),
      additionalData: new TextEncoder().encode(
        stored.aad ?? proxyKeyId(stored.player),
      ),
    },
    key,
    stored.ciphertext,
  );
  const account = privateKeyToAccount(new TextDecoder().decode(raw) as Hex);
  if (account.address !== stored.delegate) throw Error(t("代理地址不匹配"));
  unlockKeys.set(account, key);
  return account;
}

async function encryptNewKey(
  player: Address,
  password: string,
): Promise<{ account: PrivateKeyAccount; record: LocalKey }> {
  if (!password) throw Error(t("请设置本地密码"));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await derive(password, salt);
  const secret = generatePrivateKey();
  const account = privateKeyToAccount(secret);
  const aad = proxyKeyId(player);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(aad) },
    key,
    new TextEncoder().encode(secret),
  );
  unlockKeys.set(account, key);
  return {
    account,
    record: { player, delegate: account.address, salt, iv, ciphertext, aad },
  };
}

async function unlockKey(stored: LocalKey, password: string) {
  return decryptAccount(stored, await derive(password, stored.salt));
}

/** 用密码解锁指定地址的代理，不看它绑定在哪一局。 */
export async function unlockByAddress(
  player: Address,
  delegate: Address,
  password: string,
) {
  const stored = await loadKeyByAddress(player, delegate);
  if (!stored) throw Error(t("代理地址不匹配"));
  return unlockKey(stored, password);
}

export async function localAccount(
  scope: Scope,
  password: string,
  create = false,
) {
  const stored = await loadKey(scope);
  if (stored) return unlockKey(stored, password);
  if (!create) throw Error(t("请设置本地密码"));
  const { account, record } = await encryptNewKey(scope.player, password);
  const db = await database();
  try {
    await db.put("keys", record, proxyKeyId(scope.player));
  } finally {
    db.close();
  }
  return account;
}

/**
 * 生成用来替换的新代理，不需要旧密码。
 * 私钥在充 Gas 之前就先存好，之后任何一步失败，转进去的币都找得回来。
 */
export async function createReplacement(player: Address, password: string) {
  const db = await database();
  try {
    const draft = (await db.get("keys", draftId(player))) as
      | Address
      | undefined;
    const unfinished =
      draft &&
      ((await db.get("keys", archiveId(player, draft))) as
        | LocalKey
        | undefined);
    if (unfinished) {
      try {
        return await unlockKey(unfinished, password);
      } catch (error) {
        // 换了密码重试时另建一把；上次那把仍在归档里，可以转回余额。
        if (!(error instanceof DOMException && error.name === "OperationError"))
          throw error;
      }
    }
    const { account, record } = await encryptNewKey(player, password);
    const tx = db.transaction("keys", "readwrite");
    await tx.store.put(record, archiveId(player, account.address));
    await tx.store.put(account.address, draftId(player));
    await tx.done;
    return account;
  } finally {
    db.close();
  }
}

/** 新代理上链后设为当前代理，旧的转入归档。不是正在更换的地址时什么也不做。 */
export async function adoptReplacement(player: Address, delegate: Address) {
  const db = await database();
  try {
    const tx = db.transaction("keys", "readwrite");
    const draft = (await tx.store.get(draftId(player))) as Address | undefined;
    if (draft?.toLowerCase() === delegate.toLowerCase()) {
      const id = proxyKeyId(player);
      const next = await tx.store.get(archiveId(player, delegate));
      const previous = (await tx.store.get(id)) as LocalKey | undefined;
      if (next) {
        if (previous)
          await tx.store.put(
            { ...previous, aad: previous.aad ?? id },
            archiveId(player, previous.delegate),
          );
        await tx.store.put(next, id);
        await tx.store.delete(archiveId(player, delegate));
      }
      await tx.store.delete(draftId(player));
    }
    await tx.done;
  } finally {
    db.close();
  }
}

/** Player 静态字段前 20 字节是 burner。未注册时返回零地址。 */
async function readBurner(scope: Scope): Promise<Address> {
  const [playerRecord] = await chain.readContract({
    address: scope.world,
    abi: storeAbi,
    functionName: "getRecord",
    args: [playerTable, [padHex(scope.player)]],
  });
  return playerRecord.length >= 42
    ? getAddress(sliceHex(playerRecord, 0, 20))
    : zeroAddress;
}

export async function grantState(scope: Scope, delegate: Address) {
  if ((await chain.getChainId()) !== gameChain.id)
    throw Error(t("游戏世界不匹配"));
  const { number: blockNumber } = await chain.getBlock({
    blockTag: "latest",
  });
  // 代理地址写成 burner 后一直有效，直到主钱包改回去。
  const burner = await readBurner(scope);
  const authorized =
    burner !== zeroAddress && burner.toLowerCase() === delegate.toLowerCase();
  return {
    control: scope.world,
    authorized,
    burner,
    expires: 0,
    balance: await chain.getBalance({ address: delegate, blockNumber }),
  };
}

/** 代理自己发出同意。配对时主钱包还不在页面里，所以这一步必须由浏览器代理完成。 */
export async function consentProxyBurner(
  scope: Scope,
  account: PrivateKeyAccount,
) {
  const consent = await wallet.writeContract({
    address: scope.world,
    abi: burnerAbi,
    functionName: "df__authorizeBurnerFor",
    args: [scope.player],
    account,
  });
  const receipt = await chain.waitForTransactionReceipt({ hash: consent });
  if (receipt.status !== "success") throw Error(t("交易未成功"));
}

/** 代理发同意前先保证有 Gas。上一局剩下的余额通常够用。 */
async function ensureProxyGas(
  account: PrivateKeyAccount,
  main: MainSender,
  balance: bigint,
) {
  if (balance < parseEther("0.001"))
    await main.send(account.address, "0x", parseEther("0.005"));
}

/** 代理先声明同意，主钱包再把 burner 改成代理。代理需要先有 Gas。 */
export async function bindProxyBurner(
  scope: Scope,
  account: PrivateKeyAccount,
  main: MainSender,
) {
  const current = await grantState(scope, account.address);
  if (current.authorized) return current;
  await ensureProxyGas(account, main, current.balance);
  await consentProxyBurner(scope, account);
  await main.send(
    scope.world,
    encodeFunctionData({
      abi: burnerAbi,
      functionName: "df__changeBurnerWallet",
      args: [account.address],
    }),
  );
  const next = await grantState(scope, account.address);
  if (!next.authorized) throw Error(t("链上授权未生效"));
  return next;
}

/** 充 Gas 前先确认这一局还能换绑，避免白转一笔。已结束的局合约不允许更换。 */
export async function checkReplaceable(scope: Scope, delegate: Address) {
  if ((await readBurner(scope)) === zeroAddress)
    throw Error(t("请先在本局出生，再更换代理钱包"));
  await chain
    .simulateContract({
      address: scope.world,
      abi: burnerAbi,
      functionName: "df__authorizeBurnerFor",
      args: [scope.player],
      account: delegate,
    })
    .catch((error: unknown) => {
      if (String(error).includes("GameAlreadyEnded"))
        throw Error(t("本局已结束，不能再更换代理钱包"));
      throw error;
    });
}

/**
 * 更换本局代理。只要主钱包签名，忘记旧密码也能换。
 * 之后的新局沿用新地址；之前的局不受影响，仍绑定旧地址。
 */
export async function replaceProxyBurner(
  scope: Scope,
  password: string,
  main: MainSender,
) {
  const account = await createReplacement(scope.player, password);
  await checkReplaceable(scope, account.address);
  await bindProxyBurner(scope, account, main);
  await adoptReplacement(scope.player, account.address);
  return account;
}

/**
 * 新开一局时，浏览器里若已有该玩家的代理，就在出生前把 burner 准备好。
 * 未注册：只让代理同意，随后注册交易直接写入这个 burner。
 * 已注册但仍是主钱包：同意后再换绑。
 * 密码留空时使用 3 天内的免密记录。
 */
export async function prepareExistingProxyForSpawn(
  scope: Scope,
  password: string,
  main: MainSender,
) {
  const stored = await loadKey(scope);
  if (!stored) return;
  const account = password
    ? await localAccount(scope, password)
    : await rememberedAccount(scope);
  if (!account) throw Error(t("请输入本地密码"));
  const current = await grantState(scope, account.address);
  if (
    current.burner !== zeroAddress &&
    current.burner.toLowerCase() !== scope.player.toLowerCase() &&
    current.burner.toLowerCase() !== account.address.toLowerCase()
  )
    throw Error(t("本局 burner 已是其他地址，请先在设置中核对代理"));
  if (!current.authorized) {
    if (current.burner === zeroAddress) {
      // 还没注册，不能 changeBurnerWallet。同意后由注册交易写入 burner。
      await ensureProxyGas(account, main, current.balance);
      await consentProxyBurner(scope, account);
    } else {
      await bindProxyBurner(scope, account, main);
    }
  }
  const next = {
    ...scope,
    account,
    expires: (await grantState(scope, account.address)).expires,
  };
  await rememberBrowser(next);
  switchSession(next);
  return account.address;
}

/** 撤销只能由主钱包把 burner 设回自己。 */
export async function revokeProxyBurner(scope: Scope, main: MainSender) {
  await main.send(
    scope.world,
    encodeFunctionData({
      abi: burnerAbi,
      functionName: "df__changeBurnerWallet",
      args: [scope.player],
    }),
  );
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

/*
 * 免密解锁：只存不可导出的解密密钥，不存密码，也不存明文私钥。
 * 每次打开游戏续期，连续 3 天没打开就要重新输入密码。
 * 没有这条记录就是 Agent 操作模式。
 */
const UNLOCK_TTL = 3 * 24 * 60 * 60 * 1000;
const RENEW_INTERVAL = 60 * 60 * 1000;
const unlockPrefix = (player: Address) => "unlock:" + proxyKeyId(player) + ":";
const unlockId = (player: Address, delegate: Address) =>
  unlockPrefix(player) + delegate.toLowerCase();
type Remembered = { key: CryptoKey; lastOpened: number };
const isFresh = (saved: Remembered) => {
  const idle = Date.now() - saved.lastOpened;
  return idle >= 0 && idle < UNLOCK_TTL;
};

export async function rememberBrowser(s: Session) {
  const key = unlockKeys.get(s.account);
  if (!key || key.extractable) throw Error(t("请重新解锁"));
  const db = await database();
  try {
    await db.put(
      "keys",
      { key, lastOpened: Date.now() } satisfies Remembered,
      unlockId(s.player, s.account.address),
    );
  } finally {
    db.close();
  }
}

/** 忘掉该玩家的全部免密记录，下次需要输入密码。加密私钥保留。 */
export async function forgetBrowser(scope: Pick<Scope, "player">) {
  const db = await database();
  try {
    for (const id of await db.getAllKeys("keys"))
      if (typeof id === "string" && id.startsWith(unlockPrefix(scope.player)))
        await db.delete("keys", id);
  } finally {
    db.close();
  }
}

/** 续期。已过期就删除并返回 undefined；读写在同一事务里，不会复活刚删掉的记录。 */
export async function renewUnlock(player: Address, delegate: Address) {
  const db = await database();
  try {
    const id = unlockId(player, delegate);
    const tx = db.transaction("keys", "readwrite");
    const saved = (await tx.store.get(id)) as Remembered | undefined;
    if (saved && !isFresh(saved)) await tx.store.delete(id);
    else if (saved && Date.now() - saved.lastOpened > RENEW_INTERVAL)
      await tx.store.put({ ...saved, lastOpened: Date.now() }, id);
    await tx.done;
    return saved && isFresh(saved) ? saved : undefined;
  } finally {
    db.close();
  }
}

/** 免密期内直接解锁这一局的代理，否则返回 undefined。 */
export async function rememberedAccount(scope: Scope) {
  const local = await loadKey(scope);
  if (!local) return;
  const saved = await renewUnlock(scope.player, local.delegate);
  return saved && decryptAccount(local, saved.key);
}

export async function restoreBrowser(
  scope: Scope,
): Promise<Session | undefined> {
  const account = await rememberedAccount(scope);
  if (!account) return;
  const state = await grantState(scope, account.address);
  // 本局未授权不代表其他局也失效，免密记录留着。
  if (!state.authorized) return;
  return { ...scope, account, expires: state.expires };
}
