import {
  createTestClient,
  http,
  type Address,
  type Hex,
  isAddress,
  parseEther,
  zeroAddress,
} from "viem";
import { foundry } from "viem/chains";
import { chain, matches, session, wallet } from "./session";

export const localGame =
  import.meta.env.VITE_TAGAI_LOCAL === "true" &&
  location.hostname === "127.0.0.1";
export const roundWorld = import.meta.env.VITE_LOCAL_WORLD as Address;
export function runLocalGameClock() {
  const rpc = import.meta.env.VITE_DEFAULT_RPC;
  if (!localGame || !/^http:\/\/127\.0\.0\.1:\d+$/.test(rpc)) return;
  const node = createTestClient({
    chain: foundry,
    mode: "anvil",
    transport: http(rpc),
  });
  let active = true;
  let checked = false;
  let failed = false;
  let timer: ReturnType<typeof setTimeout>;
  async function pulse() {
    try {
      if (!active || document.hidden) return;
      await navigator.locks.request(
        "df-test-clock:" + rpc,
        { ifAvailable: true },
        async (lock) => {
          if (!lock || !active || document.hidden) return;
          if (!checked) {
            if ((await chain.getChainId()) !== foundry.id)
              throw Error("本地测试链不匹配");
            checked = true;
          }
          if (active && !document.hidden) await node.mine({ blocks: 1 });
        },
      );
      failed = false;
    } catch (error) {
      if (!failed && active) console.warn("本地测试链暂时无法出块", error);
      failed = true;
    } finally {
      if (active) timer = setTimeout(pulse, 2000);
    }
  }
  void pulse();
  return () => {
    active = false;
    clearTimeout(timer);
  };
}
export let copyMode = false;
export function setCopyMode(value: boolean) {
  if (localGame && value) {
    const player = identity()?.address;
    const active = session();
    if (!player || !active || !matches({ player, world: roundWorld }, active))
      return;
  }
  copyMode = value;
  window.dispatchEvent(new Event("df-mode"));
}
export function subscribeMode(fn: () => void) {
  window.addEventListener("df-mode", fn);
  return () => window.removeEventListener("df-mode", fn);
}
export function identity() {
  if (!localGame) return;
  const saved = JSON.parse(sessionStorage.getItem("df.tagai") || "null");
  if (
    saved?.expiresAt > Date.now() &&
    isAddress(saved.address) &&
    saved.address !== zeroAddress
  )
    return saved as {
      name: string;
      address: Address;
      expiresAt: number;
      walletType?: "privy" | "injected";
    };
}
export async function refreshWalletType(address: Address) {
  const saved = sessionStorage.getItem("df.tagai");
  if (!saved || identity()?.address.toLowerCase() !== address.toLowerCase())
    throw Error("无法核对当前 TagAI 钱包");
  const response = await fetch("/df-auth/wallet-type", {
    method: "POST",
    body: new URLSearchParams({ address }),
  });
  if (!response.ok) throw Error("暂时无法读取 TagAI 钱包类型");
  const { walletType } = await response.json();
  if (
    !["privy", "injected"].includes(walletType) ||
    sessionStorage.getItem("df.tagai") !== saved
  )
    throw Error("TagAI 钱包信息已变化");
  sessionStorage.setItem(
    "df.tagai",
    JSON.stringify({ ...JSON.parse(saved), walletType }),
  );
}

export async function login() {
  const response = await fetch("/df-auth/start", { method: "POST" });
  if (!response.ok) throw Error("无法启动 TagAI 登录");
  const params = await response.json();
  sessionStorage.setItem("df.login", params.studio_state);
  const loginUrl = new URL("https://tagai.fun/bsc/account/login");
  loginUrl.search = new URLSearchParams(params).toString();
  location.assign(loginUrl.href);
}
export async function localFixtureSend(
  to: Address,
  data: Hex,
  fixtureOwner: Address,
) {
  const from = identity() && fixtureOwner;
  const url = import.meta.env.VITE_DEFAULT_RPC;
  if (
    !localGame ||
    !from ||
    !/^http:\/\/127\.0\.0\.1:\d+$/.test(url) ||
    (await chain.getChainId()) !== 31337
  )
    throw Error("请重新登录本地测试局");
  const anvil = createTestClient({
    chain: foundry,
    mode: "anvil",
    transport: http(url),
  });
  return navigator.locks.request("df-local:" + from, async () => {
    if ((await chain.getBalance({ address: from })) < parseEther("0.1"))
      await anvil.setBalance({ address: from, value: parseEther("10") });
    await anvil.impersonateAccount({ address: from });
    try {
      const hash = await wallet.sendTransaction({
        account: from,
        to,
        data,
        value: 0n,
        chain: wallet.chain,
        gas: 12000000n,
      });
      const receipt = await chain.waitForTransactionReceipt({
        hash,
        timeout: 45000,
        pollingInterval: 350,
      });
      if (receipt.status !== "success") throw Error("本地交易回滚 " + hash);
      return hash;
    } finally {
      await anvil.stopImpersonatingAccount({ address: from });
    }
  });
}
