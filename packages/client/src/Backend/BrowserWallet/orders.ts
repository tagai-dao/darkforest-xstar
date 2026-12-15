import { browserAction, waitForAction } from "./history";
import { beginAction } from "./pending";
import { confirmedExchange } from "./exchange";
import { locationIdFromDecStr } from "@df/serde";
import { getMaterialScoreMultiplier } from "@df/gamelogic";
import type { MaterialType } from "@df/types";
import {
  get_ABI_from_FunctionName,
  get_SystemId_from_FunctionName,
  MOVE_SYSTEM_ID,
} from "@df/constants";
import {
  biomebaseSnarkWasmPath,
  biomebaseSnarkZkeyPath,
  moveSnarkWasmPath,
  moveSnarkZkeyPath,
  revealSnarkWasmPath,
  revealSnarkZkeyPath,
  buildContractCallArgs,
} from "@df/snarks";
import { encodeFunctionData, concatHex, toHex, type Hex } from "viem";
import { t } from "@frontend/i18n/locale";
import type { GameUIManager } from "../GameLogic/GameUIManager";
import SnarkArgsHelper from "../Utils/SnarkArgsHelper";
import {
  chain,
  wallet,
  worldAbi,
  session,
  announce,
  grantState,
  switchSession,
  type Session,
} from "./session";

export type Order = {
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
  const [wasm, key] = circuits[kind];
  const files = await SnarkArgsHelper.loadCircuitFiles(wasm, key);
  const { proof, publicSignals } = await window.snarkjs.groth16.fullProve(
    order.circuit,
    files.wasmBuffer,
    files.zkeyBuffer,
  );
  const [a, b, c] = buildContractCallArgs(proof, publicSignals);
  const signals = publicSignals.map(BigInt);
  const expected =
    kind === "move"
      ? [order.fromHash, order.toHash]
      : kind === "biome"
        ? [order.planetHash, order.biomebase]
        : [order.targetHash];
  if (expected.some((hash, index) => BigInt(hash) !== signals[index]))
    throw Error(t("证明与目标星球不匹配"));
  return { proof: [a, b, c], signals };
}
async function argsFor(name: string, o: Order): Promise<unknown[]> {
  switch (name) {
    case "move": {
      const { proof, signals } = await prove(o, "move");
      return [
        proof,
        signals,
        BigInt(o.population),
        BigInt(o.silver),
        0n,
        o.materials.map((m) => [m.resourceId, BigInt(m.amount)]),
      ];
    }
    case "revertMove":
      return [BigInt(o.moveId), toHex(BigInt(o.toPlanetHash), { size: 32 })];
    case "upgradePlanet":
      return [BigInt(o.planetHash), o.rangeTimes, o.speedTimes, o.defenseTimes];
    case "withdrawSilver":
      return [BigInt(o.planetHash), BigInt(o.amount)];
    case "withdrawMaterial":
      return [BigInt(o.planetHash), o.materialType, BigInt(o.amount)];
    case "prospectPlanet":
      return [BigInt(o.planetHash)];
    case "findingArtifact":
    case "addJunk": {
      const { proof, signals } = await prove(o, "biome");
      return name === "addJunk"
        ? [signals[0], signals[1], proof]
        : [proof, signals];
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
async function send(s: Session, o: Order, name: string) {
  announce(t("正在准备交易…"));
  const args = await argsFor(name, o);
  const data = encodeFunctionData({
    abi: get_ABI_from_FunctionName(name),
    functionName: name,
    args,
  });
  const target =
    name === "revertMove"
      ? MOVE_SYSTEM_ID
      : get_SystemId_from_FunctionName(name);
  const state = await grantState(s, s.account.address);
  if (!state.authorized) {
    if (session() === s) switchSession();
    throw Error(t("授权已失效"));
  }
  const value = BigInt(o.entryFeeWei ?? o.valueWei ?? "0");
  const { request } = await chain.simulateContract({
    address: s.world,
    abi: worldAbi,
    functionName: "callFrom",
    args: [s.player, target, data],
    account: s.account,
    value,
  });
  if (session() !== s) throw Error(t("授权已失效"));
  const hash = await wallet.writeContract(request);
  announce(t("已提交，等待链上确认") + " · " + hash.slice(0, 10));
  const receipt = await waitForAction(s, browserAction(name, hash, o));
  if (receipt.status !== "success") throw Error(t("交易未成功"));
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
  announce(t("链上已确认") + " · " + hash.slice(0, 10));
}

export function submitBrowserOrder(
  ui: GameUIManager,
  text: string,
  action?: string,
) {
  const s = session();
  if (
    !s ||
    ui.getAccount()?.toLowerCase() !== s.player.toLowerCase() ||
    ui.getContractAddress().toLowerCase() !== s.world.toLowerCase()
  )
    return false;
  const o = JSON.parse(text.slice(text.indexOf("\n") + 1)) as Order;
  if (
    !o.call.startsWith("df__") ||
    (o.call === "df__move" && (o.artifactId !== "0" || o.population === "0"))
  )
    return false;
  const release = beginAction(action ?? o.call);
  if (!release) {
    announce(t("上一笔操作确认后请重试"));
    return true;
  }
  const run = async () => {
    if (o.phase === "prospect-then-find") await send(s, o, "prospectPlanet");
    await send(s, o, o.call.slice(4));
  };
  void run()
    .catch((e) => announce(e.shortMessage || e.message || t("交易未成功")))
    .finally(release);
  return true;
}
