import { resourceToHex } from "@latticexyz/common";
import {
  type Address,
  concatHex,
  encodeAbiParameters,
  encodeFunctionData,
  formatEther,
  getAddress,
  type Hex,
  padHex,
  parseAbi,
  parseAbiParameters,
  sliceHex,
  toHex,
  zeroAddress,
} from "viem";

import {
  browserOrderFailure,
  describeOrderError,
  receiptFailure,
} from "./orderFailure";
import { type GameSigner, openGameSigner } from "./spawnSigner";
import { identity, roundWorld } from "./tagai";
export { describeOrderError } from "./orderFailure";
import {
  get_ABI_from_FunctionName,
  get_SystemId_from_FunctionName,
  MOVE_SYSTEM_ID,
} from "@df/constants";
import { getMaterialScoreMultiplier } from "@df/gamelogic";
import { locationIdFromDecStr } from "@df/serde";
import {
  biomebaseSnarkWasmPath,
  biomebaseSnarkZkeyPath,
  buildContractCallArgs,
  moveSnarkWasmPath,
  moveSnarkZkeyPath,
  revealSnarkWasmPath,
  revealSnarkZkeyPath,
} from "@df/snarks";
import type { MaterialType } from "@df/types";
import { t } from "@frontend/i18n/locale";

import {
  encodeBlsProof,
  encodeBlsRevealPayload,
} from "../../Shared/snarks/bls";
import { scoreBatch } from "../GameLogic/batchWithdrawal";
import type { GameUIManager } from "../GameLogic/GameUIManager";
import type { ActionSource } from "../Save/FileChunkSource";
import SnarkArgsHelper from "../Utils/SnarkArgsHelper";
import { confirmedExchange } from "./exchange";
import {
  browserAction,
  recordConfirmedAction,
  recordSubmittedAction,
  waitForAction,
} from "./history";
import {
  enqueueGameOrder,
  isQueuedGameCall,
  markQueueBroadcast,
  markQueueSubmitting,
  notifyOrderQueue,
  type QueuedGameAction,
  type QueueItem,
  setQueuedOrderRunner,
} from "./orderQueue";
import { beginAction } from "./pending";
import { captureMoveIntent, rebuildQueuedMove } from "./queuedMove";
import {
  announce,
  chain,
  grantState,
  matches,
  type Session,
  session,
  switchSession,
  wallet,
  worldAbi,
} from "./session";

export type Order = {
  impactProof?: "prepare" | "cached";
  proofSystem?: "groth16-bls12-381";
  namespace?: string;
  system?: string;
  action?: string;
  call: string;
  planetHash: string;
  entryFeeWei?: string;
  valueWei?: string;
  moveId: string;
  toPlanetHash: string;
  rangeTimes: number;
  speedTimes: number;
  defenseTimes: number;
  materialType: number;
  amounts: string[];
  points: string;
  amount: string;
  phase: string;
  artifactId: string;
  dataKind: string;
  targetHash: string;
  circuit: Record<string, string>;
  fromHash: string;
  toHash: string;
  population: string;
  silver: string;
  materials: { resourceId: number; amount: string }[];
  biomebase: string;
};
const circuits = {
  move: [moveSnarkWasmPath, moveSnarkZkeyPath],
  biome: [biomebaseSnarkWasmPath, biomebaseSnarkZkeyPath],
  reveal: [revealSnarkWasmPath, revealSnarkZkeyPath],
} as const;
async function prove(order: Order, kind: keyof typeof circuits) {
  const bls = order.proofSystem === "groth16-bls12-381";
  const base = `${import.meta.env.BASE_URL}zk/bls12-381/`;
  const circuit = kind === "biome" ? "biomebase" : kind;
  const [wasm, key] = bls
    ? [base + circuit + ".wasm", base + circuit + ".zkey"]
    : circuits[kind];
  const { proof, publicSignals } = await SnarkArgsHelper.proveCircuit(
    order.circuit,
    wasm,
    key,
    bls,
  );
  const [a, b, c] = buildContractCallArgs(proof, publicSignals);
  const signals = publicSignals.map(BigInt);
  const expected = {
    move: [order.fromHash, order.toHash],
    biome: [order.planetHash, order.biomebase],
    reveal: [order.targetHash],
  }[kind];
  if (expected.some((hash, index) => BigInt(hash) !== signals[index]))
    throw Error(t("证明与目标星球不匹配"));
  return { proof: [a, b, c], signals };
}
async function argsFor(name: string, o: Order): Promise<unknown[]> {
  switch (name) {
    case "moveBls":
    case "move": {
      const { proof, signals } = await prove(o, "move");
      if (name === "moveBls") {
        const materials = encodeAbiParameters(
          parseAbiParameters("(uint8 resourceId,uint256 amount)[]"),
          [
            o.materials.map((m) => ({
              resourceId: m.resourceId,
              amount: BigInt(m.amount),
            })),
          ],
        );
        return [
          encodeBlsProof(proof),
          signals,
          BigInt(o.population),
          BigInt(o.silver),
          BigInt(o.artifactId),
          0n,
          materials,
        ];
      }
      return [
        proof,
        signals,
        BigInt(o.population),
        BigInt(o.silver),
        BigInt(o.artifactId),
        o.materials.map((m) => [m.resourceId, BigInt(m.amount)]),
      ];
    }
    case "clearJunk":
      return [BigInt(o.planetHash)];
    case "revertMove":
      return [BigInt(o.moveId), toHex(BigInt(o.toPlanetHash), { size: 32 })];
    case "upgradePlanet":
      return [BigInt(o.planetHash), o.rangeTimes, o.speedTimes, o.defenseTimes];
    case "withdrawSilver":
      return [BigInt(o.planetHash), BigInt(o.amount)];
    case "withdrawResources": {
      const amounts = o.amounts.map(BigInt);
      const score = scoreBatch(BigInt(o.silver), amounts);
      if (score === 0n || score !== BigInt(o.points))
        throw Error(t("换分预览不匹配"));
      return [BigInt(o.planetHash), BigInt(o.silver), amounts];
    }
    case "withdrawMaterial":
      return [BigInt(o.planetHash), o.materialType, BigInt(o.amount)];
    case "prospectPlanet":
      return [BigInt(o.planetHash)];
    case "findArtifactBls":
    case "addJunkBls":
    case "findingArtifact":
    case "addJunk": {
      const { proof, signals } = await prove(o, "biome");
      if (name === "addJunkBls")
        return [signals[0], signals[1], encodeBlsProof(proof)];
      if (name === "findArtifactBls") return [encodeBlsProof(proof), signals];
      return name === "addJunk"
        ? [signals[0], signals[1], proof]
        : [proof, signals];
    }
    case "destroyBls":
    case "destroy": {
      const { proof, signals } = await prove(o, "reveal");
      if (signals.length !== 9) throw Error(t("证明与目标星球不匹配"));
      return [
        BigInt(o.artifactId),
        name === "destroyBls" ? encodeBlsProof(proof) : proof,
        signals,
      ];
    }
    case "shutdownArtifact":
      return [BigInt(o.planetHash), BigInt(o.artifactId)];
    case "activateArtifact":
    case "chargeArtifact": {
      let data: Hex = "0x";
      if (o.dataKind === "wormhole")
        data = toHex(BigInt(o.targetHash), { size: 32 });
      if (o.dataKind === "reveal") {
        const { proof, signals } = await prove(o, "reveal");
        if (o.proofSystem === "groth16-bls12-381") {
          return [
            BigInt(o.planetHash),
            BigInt(o.artifactId),
            encodeBlsRevealPayload([...proof, signals]),
          ];
        }
        const words = proof.flat(2).map(BigInt).concat(signals);
        if (words.length !== 17) throw Error(t("证明与目标星球不匹配"));
        data = concatHex(words.map((word) => toHex(word, { size: 32 })));
      }
      return [BigInt(o.planetHash), BigInt(o.artifactId), data];
    }
    default:
      throw Error(t("请交给 Agent 操作"));
  }
}
// Tick changes, arrivals and the randomized artifact result can change the
// execution path between estimation and inclusion inside World.callFrom.
function gasFloor(name: string): bigint | undefined {
  switch (name) {
    case "move":
    case "moveBls":
      return 3_500_000n;
    case "findArtifactBls":
    case "findingArtifact":
    case "chargeArtifact":
    case "activateArtifact":
    case "destroy":
    case "destroyBls":
      return 2_000_000n;
    case "shutdownArtifact":
    case "prospectPlanet":
    case "upgradePlanet":
    case "clearJunk":
      return 900_000n;
  }
}

export function bufferedGasLimit(estimated: bigint, floor: bigint): bigint {
  const buffered = estimated + estimated / 3n + 150_000n;
  return buffered < floor ? floor : buffered;
}

function abortIfInvalid(valid: () => boolean, source: ActionSource) {
  if (valid()) return;
  throw Error(source === "agent" ? t("授权已失效") : t("操作已取消"));
}

const storeAbi = parseAbi([
  "function getRecord(bytes32,bytes32[]) view returns(bytes,bytes32,bytes)",
]);
const planetOwnerTable = resourceToHex({
  type: "table",
  namespace: "df",
  name: "PlanetOwner",
});

function orderPlanetHash(order: Order, ui?: GameUIManager) {
  if (order.fromHash || order.planetHash)
    return order.fromHash || order.planetHash;
  // 取消出航的单子只有 moveId，要从舰队出发星球找回主人。
  if (
    (order.call === "df__revertMove" || order.call === "revertMove") &&
    ui &&
    typeof ui.getAllVoyages === "function"
  ) {
    const voyage = ui
      .getAllVoyages()
      .find((item) => String(item.eventId) === order.moveId);
    if (voyage) return voyage.fromPlanet;
  }
  return "";
}

/** 代管公会星球时，World.callFrom 必须写成星球主人，DfDelegationCtrl 才能按公会授权放行。 */
async function resolveDelegator(
  s: Session,
  order: Order,
  ui?: GameUIManager,
): Promise<Address> {
  const hash = orderPlanetHash(order, ui);
  if (!hash) return s.player;
  try {
    if (ui && typeof ui.getPlanetWithId === "function") {
      const planet = ui.getPlanetWithId(locationIdFromDecStr(hash));
      if (planet?.owner) return getAddress(planet.owner);
    }
  } catch {
    // 本地缓存没有这颗星球时，再读链上主人。
  }
  try {
    const [data] = await chain.readContract({
      address: s.world,
      abi: storeAbi,
      functionName: "getRecord",
      args: [planetOwnerTable, [padHex(toHex(BigInt(hash)), { size: 32 })]],
    });
    if (data.length >= 42) {
      const owner = getAddress(sliceHex(data, 0, 20));
      if (owner !== zeroAddress) return owner;
    }
  } catch {
    // 测试或读链失败时，仍按当前玩家提交，避免把自己的操作卡死。
  }
  return s.player;
}

const preparedImpacts = new WeakMap<Session, Map<string, unknown[]>>();

function impactProofKey(order: Order) {
  return JSON.stringify([
    order.artifactId,
    order.targetHash,
    Object.entries(order.circuit).sort(([left], [right]) =>
      left.localeCompare(right),
    ),
  ]);
}

async function send(
  s: Session | undefined,
  o: Order,
  name: string,
  valid = () => true,
  signer?: GameSigner,
  source: ActionSource = "browser",
  preparedArgs?: unknown[],
  ui?: GameUIManager,
  item?: QueueItem,
) {
  const beforeSubmit = () => {
    abortIfInvalid(valid, source);
    if (item) markQueueSubmitting(item);
  };
  announce(t("正在准备交易…"));
  abortIfInvalid(valid, source);
  const args = preparedArgs ?? (await argsFor(name, o));
  abortIfInvalid(valid, source);
  const data = encodeFunctionData({
    abi: get_ABI_from_FunctionName(name),
    functionName: name,
    args,
  });
  const target =
    name === "revertMove"
      ? MOVE_SYSTEM_ID
      : get_SystemId_from_FunctionName(name);
  const value = BigInt(o.entryFeeWei ?? o.valueWei ?? "0");
  if (!s) {
    const player = identity()?.address;
    if (!player || !signer) throw Error(t("请先登录"));
    const callData = encodeFunctionData({
      abi: parseAbi(["function call(bytes32,bytes) payable returns(bytes)"]),
      functionName: "call",
      args: [target, data],
    });
    abortIfInvalid(valid, source);
    const scope = { player, world: roundWorld };
    const hash = await signer.send(roundWorld, callData, value, {
      beforeSubmit,
      onBroadcast: (tx) => {
        if (item) markQueueBroadcast(item);
        recordSubmittedAction(scope, browserAction(name, tx, o, "tagai"));
        announce(t("已提交，等待链上确认") + " · " + tx.slice(0, 10));
      },
    });
    // The signer has already verified the receipt and the exact transaction.
    recordConfirmedAction(scope, browserAction(name, hash, o, "tagai"));
    publishExchange(scope, o, name, hash);
    announce(t("交易已确认 · {0}", hash.slice(0, 10)));
    return hash;
  }
  const state = await grantState(s, s.account.address);
  if (!state.authorized) {
    if (session() === s) switchSession();
    throw Error(t("授权已失效"));
  }
  const floor = gasFloor(name);
  const gasPrice = floor !== undefined ? await chain.getGasPrice() : undefined;
  const checkLocalGas = (limit: bigint) => {
    if (gasPrice === undefined) return;
    const required = limit * gasPrice + value;
    if (state.balance < required)
      throw Error(
        t(
          "代理钱包 Gas 不足。余额 {0}，按当前 Gas 报价和操作费至少需要 {1}。请在设置中充值 Gas。",
          formatEther(state.balance),
          formatEther(required),
        ),
      );
  };
  if (floor !== undefined) checkLocalGas(floor);
  const delegator = await resolveDelegator(s, o, ui);
  const call = {
    address: s.world,
    abi: worldAbi,
    functionName: "callFrom",
    args: [delegator, target, data],
    account: s.account,
    value,
  } as const;
  const pending = floor !== undefined ? { blockTag: "pending" as const } : {};
  const preflight = { ...call, ...pending };
  const explainPreflight = async (error: unknown): Promise<never> => {
    throw await browserOrderFailure(error, s.world, o, "preflight");
  };
  const { request } = await chain
    .simulateContract(preflight)
    .catch(explainPreflight);
  const gas =
    floor === undefined
      ? undefined
      : bufferedGasLimit(
          await chain.estimateContractGas(preflight).catch(explainPreflight),
          floor,
        );
  if (gas !== undefined && gas !== floor) checkLocalGas(gas);
  abortIfInvalid(valid, source);
  if (session() !== s) throw Error(t("授权已失效"));
  beforeSubmit();
  const hash = await wallet
    .writeContract(gas ? { ...request, gas } : request)
    .catch(async (error) => {
      throw await browserOrderFailure(error, s.world, o, "submit");
    });
  if (item) markQueueBroadcast(item);
  announce(t("已提交，等待链上确认") + " · " + hash.slice(0, 10));
  const receipt = await waitForAction(s, browserAction(name, hash, o, source));
  if (receipt.status !== "success") {
    throw Error(
      await receiptFailure(
        (limit) =>
          chain.simulateContract({
            ...call,
            gas: limit,
            blockNumber: receipt.blockNumber,
          }),
        gas,
        s.world,
        o,
        receipt.blockNumber,
        hash,
      ),
    );
  }
  publishExchange(s, o, name, hash);
  announce(t("链上已确认") + " · " + hash.slice(0, 10));
  return hash;
}

function publishExchange(
  s: Pick<Session, "player" | "world">,
  o: Order,
  name: string,
  hash: Hex,
) {
  if (name === "withdrawResources") {
    confirmedExchange.next({
      player: s.player,
      world: s.world,
      hash,
      planet: locationIdFromDecStr(o.planetHash),
      material: -1,
      amount: 0n,
      points: BigInt(o.points),
    });
  }
  if (name === "withdrawSilver" || name === "withdrawMaterial") {
    const material = name === "withdrawSilver" ? 0 : o.materialType;
    const amount = BigInt(o.amount);
    confirmedExchange.next({
      player: s.player,
      world: s.world,
      hash,
      planet: locationIdFromDecStr(o.planetHash),
      material,
      amount,
      points:
        amount *
        BigInt(
          material === 0
            ? 1
            : getMaterialScoreMultiplier(material as MaterialType),
        ),
    });
  }
}

function isPinkBombImpactOrder(order: Order, bls: boolean) {
  return (
    order.call === (bls ? "destroyBls" : "destroy") &&
    order.action === "land" &&
    order.namespace === "atf.1" &&
    order.system === "ProxySystem" &&
    order.dataKind === "reveal" &&
    !!order.circuit &&
    /^(0|[1-9][0-9]{0,77})$/.test(order.targetHash) &&
    /^[1-9][0-9]{0,9}$/.test(order.artifactId) &&
    BigInt(order.artifactId) <= 0xffffffffn &&
    order.valueWei === "0" &&
    order.entryFeeWei === undefined &&
    (order.proofSystem === "groth16-bls12-381") === bls
  );
}

export function submitBrowserOrder(
  ui: GameUIManager,
  text: string,
  action?: string,
) {
  const unavailable = (message: string) => {
    announce(message);
    return false;
  };
  const invalidOrder = () => unavailable(t("操作参数已变化，请重新发起操作。"));
  const main = identity();
  const mainScope = main && { player: main.address, world: roundWorld };
  const current = session();
  const s =
    current && mainScope && matches(current, mainScope) ? current : undefined;
  const scope = s ?? mainScope;
  if (
    !scope ||
    ui.getAccount()?.toLowerCase() !== scope.player.toLowerCase() ||
    ui.getContractAddress().toLowerCase() !== scope.world.toLowerCase()
  )
    return unavailable(t("当前钱包或 World 已变化，请重试"));
  const o = JSON.parse(text.slice(text.indexOf("\n") + 1)) as Order;
  const impact = o.call === "destroyBls" || o.call === "destroy";
  if (impact || o.action === "land") {
    if (!isPinkBombImpactOrder(o, !!ui.getHashConfig().bls))
      return invalidOrder();
  } else if (o.call === "df__destroy" || o.call === "df__destroyBls")
    return invalidOrder();
  if (
    (!impact && !o.call.startsWith("df__")) ||
    ((o.call === "df__move" || o.call === "df__moveBls") &&
      (!/^[1-9][0-9]*$/.test(o.population) ||
        !/^(0|[1-9][0-9]{0,9})$/.test(o.artifactId) ||
        BigInt(o.artifactId) > 0xffffffffn))
  )
    return invalidOrder();
  if (o.circuit) {
    const bls = !!ui.getHashConfig().bls;
    if (bls !== (o.proofSystem === "groth16-bls12-381")) return invalidOrder();
    if (o.dataKind !== "reveal" && bls !== o.call.endsWith("Bls"))
      return invalidOrder();
  }
  if (
    o.call === "df__clearJunk" &&
    !window.confirm(
      t(
        "确认取消登记？若执行时仍拥有这颗星球，将放弃所有权并清零全部升级，已花的银不退。",
      ),
    )
  )
    return true;
  if (isQueuedGameCall(o.call)) {
    const intent =
      o.call === "df__move" || o.call === "df__moveBls"
        ? captureMoveIntent(ui, o.fromHash, o.toHash)
        : undefined;
    enqueueGameOrder(
      ui,
      text,
      o,
      action ?? o.call,
      displayQueuedOrder(o),
      intent,
    );
    announce(t("已加入操作队列"));
    return true;
  }
  const release = beginAction(action ?? o.call);
  if (!release) {
    announce(t("上一笔操作确认后请重试"));
    return true;
  }
  const run = async () => {
    const signer = !s ? openGameSigner(main?.address) : undefined;
    try {
      if (o.phase === "prospect-then-find")
        await send(
          s,
          o,
          "prospectPlanet",
          undefined,
          signer,
          "browser",
          undefined,
          ui,
        );
      await send(
        s,
        o,
        impact ? o.call : o.call.slice(4),
        undefined,
        signer,
        "browser",
        undefined,
        ui,
      );
    } finally {
      signer?.close();
    }
  };
  void run()
    .catch((e) => announce(describeOrderError(e)))
    .finally(release);
  return true;
}

function displayQueuedOrder(
  o: Order,
): Omit<QueuedGameAction, "id" | "time" | "status"> {
  const row = browserAction(
    o.call.startsWith("df__") ? o.call.slice(4) : o.call,
    "0x",
    o,
  );
  return {
    action: row.action,
    from: row.from,
    to: row.to,
    amount: row.amount,
    material: row.material,
    branch: row.branch,
    item: row.item,
  };
}

function assertQueuedResources(ui: GameUIManager, o: Order) {
  if (typeof ui.getPlanetWithId !== "function") return;
  if (o.call === "df__withdrawSilver" || o.call === "df__withdrawResources") {
    const planet = ui.getPlanetWithId(locationIdFromDecStr(o.planetHash));
    const need = BigInt(o.call === "df__withdrawSilver" ? o.amount : o.silver);
    if (!planet || BigInt(Math.floor(planet.silver * 1000)) < need)
      throw Error(t("星球资源不足"));
  }
  if (o.call === "df__withdrawMaterial") {
    const planet = ui.getPlanetWithId(locationIdFromDecStr(o.planetHash));
    const held = planet?.materials?.find(
      (material) => Number(material?.materialId) === o.materialType,
    );
    if (
      !held ||
      BigInt(Math.floor(held.materialAmount * 1000)) < BigInt(o.amount)
    )
      throw Error(t("星球资源不足"));
  }
  if (o.call === "df__withdrawResources") {
    const planet = ui.getPlanetWithId(locationIdFromDecStr(o.planetHash));
    for (const [index, amount] of o.amounts.entries()) {
      if (amount === "0") continue;
      const held = planet?.materials?.find(
        (material) => Number(material?.materialId) === index + 1,
      );
      if (
        !held ||
        BigInt(Math.floor(held.materialAmount * 1000)) < BigInt(amount)
      )
        throw Error(t("星球资源不足"));
    }
  }
}

async function executeQueuedGameOrder(item: QueueItem) {
  const release = beginAction(item.pendingKey ?? item.action);
  if (!release) throw Error(t("上一笔操作确认后请重试"));
  const main = identity();
  const mainScope = main && { player: main.address, world: roundWorld };
  const current = session();
  const s =
    current && mainScope && matches(current, mainScope) ? current : undefined;
  let signer: GameSigner | undefined;
  try {
    if (
      !main ||
      main.address.toLowerCase() !== item.ui.getAccount()?.toLowerCase() ||
      item.ui.getContractAddress().toLowerCase() !== roundWorld.toLowerCase()
    )
      throw Error(t("当前钱包或 World 已变化，请重试"));
    if (item.cancelled || item.detached) throw Error(t("操作已取消"));
    if (!s) signer = openGameSigner(main.address);
    let order = item.order;
    if (item.intent) {
      const rebuilt = rebuildQueuedMove(item.ui, item.intent);
      order = JSON.parse(rebuilt.slice(rebuilt.indexOf("\n") + 1)) as Order;
      item.order = order;
      item.text = rebuilt;
      Object.assign(item, displayQueuedOrder(order));
      notifyOrderQueue();
    }
    assertQueuedResources(item.ui, order);
    const valid = () => !item.cancelled && !item.detached;
    const impact = order.call === "destroyBls" || order.call === "destroy";
    if (order.phase === "prospect-then-find")
      await send(
        s,
        order,
        "prospectPlanet",
        valid,
        signer,
        "browser",
        undefined,
        item.ui,
        item,
      );
    if (item.cancelled || item.detached) throw Error(t("操作已取消"));
    await send(
      s,
      order,
      impact ? order.call : order.call.slice(4),
      valid,
      signer,
      "browser",
      undefined,
      item.ui,
      item,
    );
  } finally {
    signer?.close();
    release();
  }
}

setQueuedOrderRunner(executeQueuedGameOrder);

export async function agentOrder(order: Order, valid: () => boolean) {
  const s = session();
  if (
    !s ||
    !valid() ||
    s.player.toLowerCase() !== identity()?.address.toLowerCase() ||
    s.world.toLowerCase() !== roundWorld.toLowerCase()
  )
    throw Error(t("代理未授权"));
  const impact = order.call === "destroyBls";
  if (impact || order.action === "land") {
    if (!isPinkBombImpactOrder(order, true))
      throw Error(t("粉红炸弹落点参数无效"));
  } else if (
    !/^df__(moveBls|revertMove|addJunkBls|clearJunk|upgradePlanet|withdrawResources|withdrawSilver|withdrawMaterial|prospectPlanet|findArtifactBls|chargeArtifact|activateArtifact|shutdownArtifact)$/.test(
      order.call,
    )
  ) {
    throw Error(t("不支持此操作"));
  }
  if (order.impactProof !== undefined && !impact)
    throw Error(t("仅粉红炸弹落点支持证明缓存"));

  const release = beginAction(order.call);
  if (!release) throw Error(t("有待确认交易"));
  try {
    let preparedArgs: unknown[] | undefined;
    if (impact && order.impactProof !== undefined) {
      const key = impactProofKey(order);
      if (order.impactProof === "prepare") {
        const grant = await grantState(s, s.account.address);
        if (!grant.authorized) throw Error(t("授权已失效"));
        const args = await argsFor("destroyBls", order);
        if (!valid() || session() !== s) throw Error(t("授权已失效"));
        let cache = preparedImpacts.get(s);
        if (!cache) {
          cache = new Map();
          preparedImpacts.set(s, cache);
        }
        if (cache.size >= 16 && !cache.has(key))
          throw Error(t("粉红炸弹证明缓存已满"));
        cache.set(key, args);
        return "prepared";
      }
      if (order.impactProof !== "cached") throw Error(t("证明缓存操作无效"));
      preparedArgs = preparedImpacts.get(s)?.get(key);
      if (!preparedArgs) throw Error(t("粉红炸弹落点证明尚未准备"));
    }
    const hash = await send(
      s,
      order,
      impact ? "destroyBls" : order.call.slice(4),
      valid,
      undefined,
      "agent",
      preparedArgs,
    );
    if (preparedArgs) preparedImpacts.get(s)?.delete(impactProofKey(order));
    return hash;
  } finally {
    release();
  }
}
