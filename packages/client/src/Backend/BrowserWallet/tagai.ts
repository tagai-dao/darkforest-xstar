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
import { chain, wallet } from "./session";

export const localGame =
  import.meta.env.VITE_TAGAI_LOCAL === "true" &&
  location.hostname === "127.0.0.1";
export const roundWorld = import.meta.env.VITE_LOCAL_WORLD as Address;
export let copyMode = false;
export function setCopyMode(value: boolean) {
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
    return saved as { name: string; address: Address; expiresAt: number };
}
export async function login() {
  const response = await fetch("/df-auth/start", { method: "POST" });
  if (!response.ok) throw Error("无法启动 TagAI 登录");
  const params = await response.json();
  sessionStorage.setItem("df.login", params.studio_state);
  location.assign(
    "https://tagai.fun/bsc/account/login?" + new URLSearchParams(params),
  );
}
export async function localSend(
  to: Address,
  data: Hex,
  value = 0n,
  fixtureOwner?: Address,
) {
  const from = identity() && (fixtureOwner ?? identity()?.address);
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
        value,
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
