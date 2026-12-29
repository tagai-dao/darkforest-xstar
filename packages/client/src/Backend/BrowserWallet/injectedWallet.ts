import { t } from "@frontend/i18n/locale";
import { type Address, type Hex, toHex } from "viem";
import { foundry } from "viem/chains";
import { chain } from "./session";
import "./injectedWallet.css";

export type InjectedProvider = {
  request(request: { method: string; params?: unknown[] }): Promise<unknown>;
  on?(event: "accountsChanged", listener: () => void): void;
  removeListener?(event: "accountsChanged", listener: () => void): void;
};

export type InjectedWallet = {
  id: string;
  name: string;
  icon?: string;
  provider: InjectedProvider;
};

async function readWallet(
  provider: InjectedProvider,
  request: Parameters<InjectedProvider["request"]>[0],
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      provider.request(request),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(Error(t("插件钱包没有响应，请打开钱包并确认已解锁后重试"))),
          8000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function resolveInjectedWallet(
  wallets: readonly InjectedWallet[],
  player: Address,
): Promise<InjectedProvider> {
  const primary = (window as unknown as { ethereum?: InjectedProvider })
    .ethereum;
  const preferredId = localStorage.getItem(
    "df.injected:" + player.toLowerCase(),
  );
  const preferred = wallets.find(({ id }) => id === preferredId)?.provider;
  const providers = [
    ...new Set(
      wallets.length ? wallets.map(({ provider }) => provider) : [primary],
    ),
  ].filter(
    (provider): provider is InjectedProvider =>
      typeof provider?.request === "function",
  );
  if (!providers.length) throw Error(t("浏览器未检测到插件钱包"));
  const isAuthorized = async (provider: InjectedProvider) => {
    try {
      return hasAddress(
        await readWallet(provider, { method: "eth_accounts" }),
        player,
      );
    } catch {
      return false;
    }
  };
  if (preferred && (await isAuthorized(preferred))) return preferred;
  const authorized = await Promise.all(providers.map(isAuthorized));
  const choices = providers.map((provider) => {
    const wallet = wallets.find((item) => item.provider === provider);
    return {
      provider,
      name: wallet?.name ?? t("浏览器默认钱包"),
      icon: wallet?.icon,
    };
  });
  const provider =
    choices.length === 1
      ? choices[0].provider
      : await chooseInjectedWallet(choices);
  await checkInjectedAddress(
    provider,
    player,
    !authorized[providers.indexOf(provider)],
  );
  const id = wallets.find((item) => item.provider === provider)?.id;
  if (id) localStorage.setItem("df.injected:" + player.toLowerCase(), id);
  return provider;
}

function chooseInjectedWallet(choices: Omit<InjectedWallet, "id">[]) {
  return new Promise<InjectedProvider>((resolve, reject) => {
    const dialog = document.createElement("dialog");
    dialog.className = "df-wallet-picker";
    dialog.setAttribute("aria-label", t("选择插件钱包"));
    const heading = document.createElement("h2");
    heading.textContent = t("选择插件钱包");
    dialog.append(heading);
    const options = document.createElement("div");
    options.className = "df-wallet-picker-options";
    dialog.append(options);
    function close() {
      dialog.close();
      dialog.remove();
    }
    for (const { name, icon, provider } of choices) {
      const button = document.createElement("button");
      button.type = "button";
      const logo = document.createElement("span");
      logo.className = "df-wallet-picker-logo";
      logo.setAttribute("aria-hidden", "true");
      if (
        typeof icon === "string" &&
        /^data:image\/(?:png|webp|svg\+xml|jpeg|gif)[;,]/i.test(icon)
      ) {
        const image = document.createElement("img");
        image.alt = "";
        image.addEventListener("error", () => image.remove(), { once: true });
        image.src = icon;
        logo.append(image);
      }
      const label = document.createElement("span");
      label.textContent = name;
      button.append(logo, label);
      button.onclick = () => {
        close();
        resolve(provider);
      };
      options.append(button);
    }
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "df-wallet-picker-cancel";
    cancel.textContent = t("取消");
    cancel.onclick = () => dialog.close();
    dialog.append(cancel);
    const isBackdrop = (event: MouseEvent) => {
      if (event.target !== dialog) return false;
      const { left, right, top, bottom } = dialog.getBoundingClientRect();
      return (
        event.clientX < left ||
        event.clientX >= right ||
        event.clientY < top ||
        event.clientY >= bottom
      );
    };
    let startedOnBackdrop = false;
    dialog.addEventListener("pointerdown", (event) => {
      startedOnBackdrop = isBackdrop(event);
    });
    dialog.addEventListener("click", (event) => {
      if (startedOnBackdrop && isBackdrop(event)) dialog.close();
      startedOnBackdrop = false;
    });
    dialog.addEventListener(
      "close",
      () => {
        dialog.remove();
        reject(Error(t("已取消钱包选择")));
      },
      { once: true },
    );
    document.body.append(dialog);
    try {
      dialog.showModal();
    } catch (error) {
      dialog.remove();
      reject(error);
    }
  });
}

export function injectedWallets() {
  return new Promise<InjectedWallet[]>((resolve) => {
    const wallets: InjectedWallet[] = [];
    const stop = discoverInjectedWallets((wallet) => {
      if (!wallets.some((other) => other.provider === wallet.provider))
        wallets.push(wallet);
    });
    setTimeout(() => {
      stop();
      resolve(wallets);
    }, 270);
  });
}

export function discoverInjectedWallets(add: (wallet: InjectedWallet) => void) {
  function announced(event: Event) {
    const { detail } = event as CustomEvent<{
      info?: { rdns?: string; name?: string; icon?: string };
      provider?: InjectedProvider;
    }>;
    if (detail?.info?.rdns && detail.info.name && detail.provider?.request) {
      add({
        id: detail.info.rdns,
        name: detail.info.name,
        icon: detail.info.icon,
        provider: detail.provider,
      });
    }
  }
  window.addEventListener("eip6963:announceProvider", announced);
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  return () => {
    window.removeEventListener("eip6963:announceProvider", announced);
  };
}

export async function checkInjectedAddress(
  provider: InjectedProvider,
  player: Address,
  connect = false,
) {
  if (connect) {
    const existing = await readWallet(provider, { method: "eth_accounts" });
    if (
      Array.isArray(existing) &&
      existing.length &&
      !hasAddress(existing, player)
    ) {
      try {
        await provider.request({
          method: "wallet_requestPermissions",
          params: [{ eth_accounts: {} }],
        });
      } catch (error) {
        if (
          !(
            error &&
            typeof error === "object" &&
            "code" in error &&
            (error.code === 4200 || error.code === -32601)
          )
        )
          throw error;
      }
    }
  }
  const accounts = connect
    ? await provider.request({ method: "eth_requestAccounts" })
    : await readWallet(provider, { method: "eth_accounts" });
  if (!hasAddress(accounts, player))
    throw Error(t("请在插件钱包选择与 TagAI 账号绑定的地址 {0}", player));
}

function hasAddress(accounts: unknown, player: Address) {
  return (
    Array.isArray(accounts) &&
    accounts.some(
      (address) =>
        typeof address === "string" &&
        address.toLowerCase() === player.toLowerCase(),
    )
  );
}

export async function sendInjectedTransaction(
  provider: InjectedProvider,
  player: Address,
  to: Address,
  data: Hex,
  value: bigint,
  rpc: string,
  checkIdentity: () => void,
): Promise<Hex> {
  const chainId = toHex(chain.chain.id);
  const current = () => readWallet(provider, { method: "eth_chainId" });
  const switchChain = () =>
    provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId }],
    });
  if ((await current()) !== chainId) {
    try {
      await switchChain();
    } catch (error) {
      if (
        !(
          error &&
          typeof error === "object" &&
          "code" in error &&
          error.code === 4902
        )
      )
        throw error;
      await provider.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId,
            chainName:
              chain.chain.id === foundry.id
                ? t("Dark Forest 本地测试链")
                : chain.chain.name,
            nativeCurrency: chain.chain.nativeCurrency,
            rpcUrls: [rpc.replace("127.0.0.1", "localhost")],
          },
        ],
      });
      if ((await current()) !== chainId) await switchChain();
    }
  }
  if ((await current()) !== chainId) throw Error(t("插件钱包未切换到游戏链"));
  const block = await chain.getBlock();
  const walletBlock = await readWallet(provider, {
    method: "eth_getBlockByNumber",
    params: [toHex(block.number), false],
  });
  if (
    typeof walletBlock !== "object" ||
    !walletBlock ||
    !("hash" in walletBlock) ||
    walletBlock.hash !== block.hash
  )
    throw Error(
      t(
        "插件钱包连接的不是当前 DF 游戏链，请检查网络 RPC {0}",
        rpc.replace("127.0.0.1", "localhost"),
      ),
    );
  await checkInjectedAddress(provider, player);
  if ((await current()) !== chainId) throw Error(t("签名前插件钱包网络已切换"));
  checkIdentity();
  const hash = await provider.request({
    method: "eth_sendTransaction",
    params: [{ from: player, to, data, value: toHex(value) }],
  });
  if (typeof hash !== "string" || !/^0x[0-9a-f]{64}$/i.test(hash))
    throw Error(t("插件钱包未返回有效的交易哈希"));
  return hash as Hex;
}
