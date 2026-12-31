import { t } from "@frontend/i18n/locale";
import {
  type Address,
  encodeFunctionData,
  type Hex,
  keccak256,
  parseAbi,
  sliceHex,
  toHex,
} from "viem";
import { foundry } from "viem/chains";

import {
  type InjectedProvider,
  injectedWallets,
  resolveInjectedWallet,
  sendInjectedTransaction,
} from "./injectedWallet";
import { type FundingProof, requireFundingBalance } from "./proxyFunding";
import { chain } from "./session";

type SendOptions = {
  funding?: FundingProof;
  pendingPurchase?: "token" | "nft";
  beforeSubmit?: () => void;
  onBroadcast?: (hash: Hex) => void;
};
import { identity, roundWorld } from "./tagai";

const protocol = "df-game-sign-v1";
const defaultTagAISignerUrl =
  "https://tagai.fun/assets/df-transaction-review.html";
const approvalAbi = parseAbi([
  "function approve(address spender,uint256 amount) returns(bool)",
]);

export type SpawnSigner = (data: Hex) => Promise<void>;

function openPrivySigner(player: Address) {
  const url = new URL(
    import.meta.env.VITE_TAGAI_SPAWN_SIGNER_URL || defaultTagAISignerUrl,
  );
  if (url.origin !== "https://tagai.fun" || url.username || url.password)
    throw Error(t("官方 TagAI Privy 签名入口尚未接通"));
  const opened = window.open(url.href, "_blank", "popup,width=520,height=720");
  if (!opened) throw Error(t("浏览器拦截了 TagAI 签名窗口，请允许弹窗后重试"));
  const popup = opened;

  function request(
    to: Address,
    data: Hex,
    value: bigint,
    chainId: number,
    funding?: FundingProof,
  ): Promise<Hex> {
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const payload = {
        protocol,
        id,
        type: "request",
        from: player,
        to,
        world: roundWorld,
        data,
        value: toHex(value),
        ...(funding && { funding }),
        chainId,
      };
      let accepted = false;
      function finish(error?: Error, hash?: Hex) {
        clearInterval(interval);
        clearTimeout(timeout);
        window.removeEventListener("message", receive);
        if (error) reject(error);
        else if (hash) resolve(hash);
      }
      function receive(event: MessageEvent) {
        if (event.origin !== url.origin || event.source !== popup) return;
        const msg = event.data;
        if (msg?.protocol !== protocol || msg.id !== id) return;
        if (msg.type === "accepted") accepted = true;
        if (msg.type === "result" && /^0x[0-9a-f]{64}$/i.test(msg.hash ?? ""))
          finish(undefined, msg.hash);
        if (msg.type === "error" && typeof msg.error === "string")
          finish(Error(msg.error.slice(0, 240)));
      }
      function dispatch() {
        if (popup.closed) finish(Error(t("TagAI 签名窗口已关闭")));
        else if (!accepted) popup.postMessage(payload, url.origin);
      }
      window.addEventListener("message", receive);
      const interval = setInterval(dispatch, 350);
      const timeout = setTimeout(
        () => finish(Error(t("等待 TagAI 签名超时，请先核对链上记录"))),
        180_000,
      );
      dispatch();
    });
  }
  return { request, close: () => popup.close() };
}

export function openGameSigner(
  player = identity()?.address,
  plugin?: InjectedProvider,
  notifyFunding?: (message: string) => void,
) {
  const rpc =
    import.meta.env.VITE_DEFAULT_RPC || chain.chain.rpcUrls.default.http[0];
  if (chain.chain.id === foundry.id && !/^http:\/\/127\.0\.0\.1:\d+$/.test(rpc))
    throw Error(t("游戏链不匹配"));
  const session = identity();
  if (
    !player ||
    !session ||
    !["injected", "privy"].includes(session.walletType ?? "") ||
    session.address.toLowerCase() !== player.toLowerCase()
  )
    throw Error(t("请重新登录 TagAI，以核对账号绑定的钱包类型"));
  const checkIdentity = () => {
    const current = identity();
    if (
      current?.address.toLowerCase() !== player.toLowerCase() ||
      current.walletType !== session.walletType
    )
      throw Error(t("TagAI 登录已变化，请重新登录"));
  };
  const privy =
    session.walletType === "privy" ? openPrivySigner(player) : undefined;
  let provider = plugin;
  const request = async (
    to: Address,
    data: Hex,
    value: bigint,
    chainId: number,
    options: SendOptions,
  ) => {
    const beforeSubmit = () => {
      checkIdentity();
      options.beforeSubmit?.();
    };
    if (privy) {
      beforeSubmit();
      return privy.request(to, data, value, chainId, options.funding);
    }
    provider ??= await resolveInjectedWallet(await injectedWallets(), player);
    return sendInjectedTransaction(
      provider,
      player,
      to,
      data,
      value,
      rpc,
      beforeSubmit,
    );
  };

  const submit = async (
    to: Address,
    data: Hex,
    value: bigint,
    minimumApproval?: bigint,
    options: SendOptions = {},
  ): Promise<Hex> => {
    checkIdentity();
    const chainId = await chain.getChainId();
    if (chainId !== chain.chain.id) throw Error(t("游戏链不匹配"));
    // A refreshed quote changes the deadline or fee. Reconcile any pending
    // purchase in this tab before asking the wallet to spend a second time.
    const intent = options.pendingPurchase
      ? ["home-purchase", options.pendingPurchase]
      : [to.toLowerCase(), keccak256(data), value.toString()];
    const key = [
      "df.game.tx",
      chainId,
      roundWorld,
      player.toLowerCase(),
      ...intent,
    ].join(":");
    let hash = sessionStorage.getItem(key) as Hex | null;
    const resumingPurchase = Boolean(hash && options.pendingPurchase);
    if (!hash) {
      if (data === "0x" && value > 0n) {
        await requireFundingBalance(chain, player, to, value);
        notifyFunding?.(t("请在主钱包核对收款代理地址 {0}", to));
      }
      hash = await request(to, data, value, chainId, options);
      sessionStorage.setItem(key, hash);
    }
    options.onBroadcast?.(hash);
    const receipt = await chain
      .waitForTransactionReceipt({
        hash,
        timeout: 45_000,
        pollingInterval: 350,
      })
      .catch((error) => {
        if (options.pendingPurchase)
          throw Error(t("购买已广播，等待确认。再次点击会先核对这笔交易。"));
        throw error;
      });
    const sent = await chain.getTransaction({ hash: receipt.transactionHash });
    sessionStorage.removeItem(key);
    const actual = sent.input.toLowerCase() as Hex;
    const expected = data.toLowerCase() as Hex;
    // Wallets can edit the final uint256 of ERC-20 approve. The selector and spender must match exactly.
    const editedApproval =
      minimumApproval !== undefined &&
      actual.length === expected.length &&
      sliceHex(actual, 0, 36) === sliceHex(expected, 0, 36);
    if (
      sent.from.toLowerCase() !== player.toLowerCase() ||
      sent.to?.toLowerCase() !== to.toLowerCase() ||
      sent.value !== value ||
      (actual !== expected && !editedApproval)
    ) {
      if (resumingPurchase)
        throw Error(t("已查到上一笔交易，本次未再次提交，请核对链上记录。"));
      throw Error(t("签名钱包返回的交易与本局请求不匹配"));
    }
    if (receipt.status !== "success")
      throw Error(t("交易回滚 {0}", receipt.transactionHash));
    if (editedApproval && BigInt(sliceHex(actual, 36)) < minimumApproval)
      throw Error(t("钱包确认的 AIPRO 授权额度低于本次购银所需金额"));
    return receipt.transactionHash;
  };
  const send = (to: Address, data: Hex, value = 0n, options?: SendOptions) =>
    submit(to, data, value, undefined, options);
  const approveToken = (
    token: Address,
    spender: Address,
    amount: bigint,
    minimum: bigint,
  ) =>
    submit(
      token,
      encodeFunctionData({
        abi: approvalAbi,
        functionName: "approve",
        args: [spender, amount],
      }),
      0n,
      minimum,
    );
  const sign: SpawnSigner = async (data) => {
    await send(roundWorld, data);
  };
  return { sign, send, approveToken, close: () => privy?.close() };
}

export async function openSpawnSigner(
  player: Address,
  plugin?: InjectedProvider,
  notifyFunding?: (message: string) => void,
) {
  if ((await chain.getChainId()) !== chain.chain.id)
    throw Error(t("游戏链不匹配"));
  const balance = await chain.getBalance({ address: player });
  if (balance === 0n)
    throw Error(
      t(
        "主钱包 Gas 余额为 0。请先自行向主钱包 {0} 充值 {1}，再确认出生。",
        player,
        chain.chain.id === 56 ? "BNB" : "ETH",
      ),
    );
  return openGameSigner(player, plugin, notifyFunding);
}
export type GameSigner = ReturnType<typeof openGameSigner>;
