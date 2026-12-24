import { t } from "@frontend/i18n/locale";
import {
  createTestClient,
  http,
  type Address,
  isAddress,
  zeroAddress,
} from "viem";
import { foundry } from "viem/chains";
import { chain } from "./session";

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
              throw Error(t("本地测试链不匹配"));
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
      playerName?: string;
      address: Address;
      expiresAt: number;
      walletType?: "privy" | "injected";
    };
}
export async function refreshTagAIProfile(address: Address) {
  const saved = sessionStorage.getItem("df.tagai");
  if (!saved || identity()?.address.toLowerCase() !== address.toLowerCase())
    throw Error(t("无法核对当前 TagAI 钱包"));
  const response = await fetch("/df-auth/wallet-type", {
    method: "POST",
    body: new URLSearchParams({ address }),
  });
  if (!response.ok) throw Error(t("暂时无法读取 TagAI 钱包类型"));
  const { walletType, playerName } = await response.json();
  if (
    !["privy", "injected"].includes(walletType) ||
    typeof playerName !== "string" ||
    !playerName ||
    sessionStorage.getItem("df.tagai") !== saved
  )
    throw Error(t("TagAI 钱包信息已变化"));
  sessionStorage.setItem(
    "df.tagai",
    JSON.stringify({ ...JSON.parse(saved), walletType, playerName }),
  );
}

export async function login() {
  const response = await fetch("/df-auth/start", { method: "POST" });
  if (!response.ok) throw Error(t("无法启动 TagAI 登录"));
  const params = await response.json();
  sessionStorage.setItem("df.login", params.studio_state);
  const loginUrl = new URL("https://tagai.fun/bsc/account/login");
  loginUrl.search = new URLSearchParams(params).toString();
  location.assign(loginUrl.href);
}
