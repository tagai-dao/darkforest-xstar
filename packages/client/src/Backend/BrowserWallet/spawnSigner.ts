import { t } from "@frontend/i18n/locale";
import {
  createTestClient,
  encodeFunctionData,
  http,
  keccak256,
  parseAbi,
  parseEther,
  sliceHex,
  toHex,
  type Address,
  type Hex,
} from "viem";
import { foundry } from "viem/chains";
import {
  injectedWallets,
  resolveInjectedWallet,
  sendInjectedTransaction,
  type InjectedProvider,
} from "./injectedWallet";
import { chain } from "./session";
import { identity, localGame, roundWorld } from "./tagai";

const protocol = "df-game-sign-v1";
const defaultTagAISignerUrl = "https://tagai.fun/assets/df-transaction-review.html";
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
  fundTestSpawn = false,
) {
  const rpc = import.meta.env.VITE_DEFAULT_RPC;
  if (!localGame || !/^http:\/\/127\.0\.0\.1:\d+$/.test(rpc))
    throw Error(t("本地测试链不匹配"));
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
  ) => {
    if (privy) return privy.request(to, data, value, chainId);
    provider ??= await resolveInjectedWallet(await injectedWallets(), player);
    return sendInjectedTransaction(
      provider,
      player,
      to,
      data,
      value,
      rpc,
      checkIdentity,
    );
  };

  const submit = async (
    to: Address,
    data: Hex,
    value: bigint,
    minimumApproval?: bigint,
  ): Promise<Hex> => {
    checkIdentity();
    const chainId = await chain.getChainId();
    if (chainId !== foundry.id) throw Error(t("本地测试链不匹配"));
    const key = [
      "df.game.tx",
      roundWorld,
      player.toLowerCase(),
      to.toLowerCase(),
      keccak256(data),
      value.toString(),
    ].join(":");
    let hash = sessionStorage.getItem(key) as Hex | null;
    if (!hash) {
      if (
        !privy &&
        fundTestSpawn &&
        (await chain.getBalance({ address: player })) < parseEther("0.1")
      )
        await createTestClient({
          chain: foundry,
          mode: "anvil",
          transport: http(rpc),
        }).setBalance({ address: player, value: parseEther("10") });
      hash = await request(to, data, value, chainId);
      sessionStorage.setItem(key, hash);
    }
    const receipt = await chain.waitForTransactionReceipt({
      hash,
      timeout: 45_000,
      pollingInterval: 350,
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
      throw Error(t("签名钱包返回的交易与本局请求不匹配"));
    }
    if (receipt.status !== "success")
      throw Error(t("本地交易回滚 {0}", receipt.transactionHash));
    if (editedApproval && BigInt(sliceHex(actual, 36)) < minimumApproval)
      throw Error(t("钱包确认的 AIPRO 授权额度低于本次购银所需金额"));
    return receipt.transactionHash;
  };
  const send = (to: Address, data: Hex, value = 0n) => submit(to, data, value);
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
) {
  if ((await chain.getChainId()) !== foundry.id)
    throw Error(t("本地测试链不匹配"));
  const balance = await chain.getBalance({ address: player });
  if (balance === 0n)
    throw Error(t("当前钱包在本地链上的 Gas 余额为 0，请充值后再确认出生。"));
  return openGameSigner(player, plugin, true);
}
export type GameSigner = ReturnType<typeof openGameSigner>;
