import {
  ARTIFACT_SYSTEM_ABI,
  ARTIFACT_SYSTEM_ID,
  MOVE_SYSTEM_ABI,
  PINK_BOMB_SYSTEM_ABI,
  PINK_BOMB_SYSTEM_ID,
  PLANET_JUNK_SYSTEM_ABI,
  PLANET_JUNK_SYSTEM_ID,
} from "@df/constants";
import {
  decodeAbiParameters,
  decodeFunctionData,
  getAddress,
  zeroHash,
} from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { GameUIManager } from "../GameLogic/GameUIManager";
import SnarkArgsHelper from "../Utils/SnarkArgsHelper";
import * as history from "./history";
import {
  cancelQueuedAction,
  detachQueuedOrders,
  queuedGameActions,
  resetOrderQueue,
} from "./orderQueue";
import {
  agentOrder,
  bufferedGasLimit,
  describeOrderError,
  type Order,
  submitBrowserOrder,
} from "./orders";
import { beginAction, pendingAction, subscribePending } from "./pending";
import * as sessions from "./session";
import * as gameSigner from "./spawnSigner";

const gameSession = vi.hoisted(() => ({
  enabled: true,
  player: "0x1111111111111111111111111111111111111111" as const,
  world: "0x2222222222222222222222222222222222222222" as const,
}));
vi.mock("./tagai", () => ({
  roundWorld: gameSession.world,
  identity: () =>
    gameSession.enabled ? { address: gameSession.player } : undefined,
}));

const player = getAddress("0x1111111111111111111111111111111111111111");
const world = getAddress("0x2222222222222222222222222222222222222222");
const ui = {
  getAccount: () => player,
  getContractAddress: () => world,
} as GameUIManager;
const upgrade =
  'DARKFOREST_UPGRADE\n{"call":"df__upgradePlanet","planetHash":"42","rangeTimes":1,"speedTimes":0,"defenseTimes":0,"entryFeeWei":"123"}';
beforeEach(() => {
  gameSession.enabled = true;
  vi.spyOn(sessions.chain, "estimateContractGas").mockResolvedValue(527642n);
  vi.spyOn(sessions.chain, "getGasPrice").mockResolvedValue(1_000_000_000n);
  vi.spyOn(sessions.chain, "readContract").mockRejectedValue(
    new Error("no planet owner"),
  );
});
afterEach(() => {
  resetOrderQueue();
  sessions.switchSession();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each([true, false])(
  "checks a local round proxy before signing an upgrade (authorized=%s)",
  async (authorized) => {
    const account = privateKeyToAccount(generatePrivateKey());
    sessions.switchSession({ player, world, account, expires: 123 });
    const mainWallet = vi.spyOn(gameSigner, "openGameSigner");
    const grant = vi.spyOn(sessions, "grantState").mockResolvedValue({
      control: world,
      burner: authorized ? account.address : player,
      authorized,
      balance: 10n ** 18n,
      expires: 123,
    });
    const simulate = vi
      .spyOn(sessions.chain, "simulateContract")
      .mockResolvedValue({ request: {} } as never);
    const send = vi
      .spyOn(sessions.wallet, "writeContract")
      .mockResolvedValue(zeroHash);
    const record = vi.spyOn(history, "waitForAction");
    vi.spyOn(sessions.chain, "waitForTransactionReceipt").mockResolvedValue({
      status: "success",
    } as never);

    expect(submitBrowserOrder(ui, upgrade)).toBe(true);
    await vi.waitFor(() => {
      expect(grant).toHaveBeenCalledOnce();
      expect(pendingAction()).toBeUndefined();
    });
    expect(mainWallet).not.toHaveBeenCalled();
    if (authorized) {
      expect(simulate).toHaveBeenCalledWith(
        expect.objectContaining({
          account,
          functionName: "callFrom",
          address: world,
        }),
      );
      expect(send).toHaveBeenCalledOnce();
      expect(record).toHaveBeenCalledWith(
        expect.objectContaining({ player, world }),
        expect.objectContaining({ source: "browser" }),
      );
    } else {
      expect(send).not.toHaveBeenCalled();
    }
  },
);

it("submits a guild planet order as the planet owner", async () => {
  const owner = getAddress("0x4444444444444444444444444444444444444444");
  const account = privateKeyToAccount(generatePrivateKey());
  sessions.switchSession({ player, world, account, expires: 0 });
  vi.spyOn(sessions, "grantState").mockResolvedValue({
    control: world,
    burner: sessions.session()?.account.address ?? player,
    authorized: true,
    balance: 10n ** 18n,
    expires: 0,
  });
  const simulate = vi
    .spyOn(sessions.chain, "simulateContract")
    .mockResolvedValue({ request: {} } as never);
  vi.spyOn(sessions.wallet, "writeContract").mockResolvedValue(zeroHash);
  vi.spyOn(history, "waitForAction").mockResolvedValue({
    status: "success",
  } as never);
  vi.spyOn(sessions.chain, "waitForTransactionReceipt").mockResolvedValue({
    status: "success",
  } as never);
  const guildUi = {
    ...ui,
    getPlanetWithId: () => ({ owner }),
  } as unknown as GameUIManager;
  expect(submitBrowserOrder(guildUi, upgrade)).toBe(true);
  await vi.waitFor(() => expect(simulate).toHaveBeenCalled());
  expect(simulate).toHaveBeenCalledWith(
    expect.objectContaining({
      functionName: "callFrom",
      args: [owner, expect.any(String), expect.any(String)],
    }),
  );
});

it.each([false, true])(
  "records a direct TagAI-wallet action as TagAI (proxy paused=%s)",
  async (paused) => {
    if (paused) {
      const account = privateKeyToAccount(generatePrivateKey());
      sessions.switchSession({ player, world, account, expires: 123 });
      sessions.setProxyPaused(true);
      await expect(
        agentOrder(JSON.parse(upgrade.split("\n")[1]), () => true),
      ).rejects.toThrow("代理未授权");
    }
    const signer = vi.spyOn(gameSigner, "openGameSigner").mockReturnValue({
      approveToken: vi.fn(),
      send: vi.fn().mockResolvedValue(zeroHash),
      sign: vi.fn(),
      close: vi.fn(),
    });
    const recorded = vi.spyOn(history, "recordConfirmedAction");
    expect(submitBrowserOrder(ui, upgrade)).toBe(true);
    await vi.waitFor(() => expect(pendingAction()).toBeUndefined());
    expect(signer).toHaveBeenCalledExactlyOnceWith(player);
    expect(recorded).toHaveBeenCalledExactlyOnceWith(
      { player, world },
      expect.objectContaining({ source: "tagai" }),
    );
  },
);

it("handles an invalid local order in the game without falling through to command copying", () => {
  const signer = vi.spyOn(gameSigner, "openGameSigner");
  expect(
    submitBrowserOrder(
      ui,
      'DARKFOREST_MOVE\n{"call":"df__moveBls","population":"0","artifactId":"0"}',
    ),
  ).toBe(false);
  expect(sessions.getNotice()).toBe("操作参数已变化，请重新发起操作。");
  expect(signer).not.toHaveBeenCalled();
});

it("records a paired Agent action as Agent even though the proxy signs it", async () => {
  const account = privateKeyToAccount(generatePrivateKey());
  sessions.switchSession({ player, world, account, expires: 123 });
  vi.spyOn(sessions, "grantState").mockResolvedValue({
    control: world,
    burner: sessions.session()?.account.address ?? player,
    authorized: true,
    balance: 10n ** 18n,
    expires: 123,
  });
  vi.spyOn(sessions.chain, "simulateContract").mockResolvedValue({
    request: {},
  } as never);
  vi.spyOn(sessions.wallet, "writeContract").mockResolvedValue(zeroHash);
  const recorded = vi
    .spyOn(history, "waitForAction")
    .mockResolvedValue({ status: "success" } as never);
  await agentOrder(JSON.parse(upgrade.split("\n")[1]), () => true);
  expect(recorded).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ player, world }),
    expect.objectContaining({ source: "agent" }),
  );
});

it("reports a local proxy's required Gas budget before trying callFrom", async () => {
  sessions.switchSession({
    player,
    world,
    account: privateKeyToAccount(generatePrivateKey()),
    expires: 123,
  });
  vi.spyOn(sessions, "grantState").mockResolvedValue({
    control: world,
    burner: sessions.session()?.account.address ?? player,
    authorized: true,
    balance: 700_000_000_000_000n,
    expires: 123,
  });
  const simulate = vi.spyOn(sessions.chain, "simulateContract");
  const write = vi.spyOn(sessions.wallet, "writeContract");
  await expect(
    agentOrder(JSON.parse(upgrade.split("\n")[1]), () => true),
  ).rejects.toThrow(
    "余额 0.0007，按当前 Gas 报价和操作费至少需要 0.000900000000000123",
  );
  expect(simulate).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});
it("routes eligible orders only from a matching, unlocked device through World.callFrom", async () => {
  gameSession.enabled = false;
  expect(submitBrowserOrder(ui, upgrade)).toBe(false);
  expect(sessions.getNotice()).toBe("当前钱包或 World 已变化，请重试");
  gameSession.enabled = true;
  const account = privateKeyToAccount(generatePrivateKey());
  sessions.switchSession({ player, world, account, expires: 123 });
  expect(
    submitBrowserOrder(
      { ...ui, getAccount: () => world } as GameUIManager,
      upgrade,
    ),
  ).toBe(false);
  expect(
    submitBrowserOrder(
      ui,
      'DARKFOREST_MOVE\n{"call":"df__move","artifactId":"7","population":"0"}',
    ),
  ).toBe(false);
  expect(
    submitBrowserOrder(
      ui,
      'DARKFOREST_MOVE\n{"call":"df__moveBls","artifactId":"7","population":"0","proofSystem":"groth16-bls12-381"}',
    ),
  ).toBe(false);
  vi.spyOn(sessions, "grantState").mockResolvedValue({
    control: world,
    burner: sessions.session()?.account.address ?? player,
    authorized: true,
    balance: 10n ** 18n,
    expires: 123,
  });
  const simulated = vi
    .spyOn(sessions.chain, "simulateContract")
    .mockResolvedValue({ request: {} } as never);
  const signed = vi
    .spyOn(sessions.wallet, "writeContract")
    .mockResolvedValue(zeroHash);
  vi.spyOn(sessions.chain, "waitForTransactionReceipt").mockResolvedValue({
    status: "success",
  } as never);
  expect(submitBrowserOrder(ui, upgrade)).toBe(true);
  await vi.waitFor(() => expect(signed).toHaveBeenCalledTimes(1));
  expect(signed).toHaveBeenCalledWith(
    expect.objectContaining({ gas: 900000n }),
  );
  expect(simulated).toHaveBeenCalledWith(
    expect.objectContaining({
      address: world,
      blockTag: "pending",
      account,
      value: 123n,
      functionName: "callFrom",
      args: [
        player,
        "0x73796466000000000000000000000000506c616e657455706772616465537973",
        expect.stringMatching(/^0x1432e03f/),
      ],
    }),
  );
});

it.each([
  ["withdrawSilver", 0, 1000n],
  ["withdrawMaterial", 1, 105000n],
  ["withdrawResources", -1, 226000n],
] as const)(
  "emits a confirmed %s animation for the current player",
  async (name, material, points) => {
    const account = privateKeyToAccount(generatePrivateKey());
    sessions.switchSession({ player, world, account, expires: 123 });
    vi.spyOn(sessions, "grantState").mockResolvedValue({
      control: world,
      burner: sessions.session()?.account.address ?? player,
      authorized: true,
      balance: 10n ** 18n,
      expires: 123,
    } as Awaited<ReturnType<typeof sessions.grantState>>);
    vi.spyOn(sessions.chain, "simulateContract").mockResolvedValue({
      request: {},
    } as never);
    vi.spyOn(sessions.wallet, "writeContract").mockResolvedValue(zeroHash);
    vi.spyOn(sessions.chain, "waitForTransactionReceipt").mockResolvedValue({
      status: "success",
    } as never);
    const { confirmedExchange } = await import("./exchange");
    const received = vi.fn();
    const sub = confirmedExchange.subscribe(received);
    try {
      expect(
        submitBrowserOrder(
          ui,
          "ORDER\n" +
            JSON.stringify({
              call: "df__" + name,
              planetHash: "42",
              amount: "1000",
              materialType: material,
              ...(name === "withdrawResources"
                ? {
                    silver: "1000",
                    amounts: ["1000", "0", "1000", ...Array(8).fill("0")],
                    points: "226000",
                  }
                : {}),
            }),
        ),
      ).toBe(true);
      await vi.waitFor(() =>
        expect(received).toHaveBeenCalledWith(
          expect.objectContaining({
            player,
            world,
            material,
            points,
            amount: material === -1 ? 0n : 1000n,
            hash: zeroHash,
          }),
        ),
      );
    } finally {
      sub.unsubscribe();
    }
  },
);

it.each(["success", "reverted"] as const)(
  "runs queued upgrades one after another until a %s receipt",
  async (status) => {
    const account = privateKeyToAccount(generatePrivateKey());
    sessions.switchSession({ player, world, account, expires: 123 });
    vi.spyOn(sessions, "grantState").mockResolvedValue({
      control: world,
      burner: sessions.session()?.account.address ?? player,
      authorized: true,
      balance: 10n ** 18n,
      expires: 123,
    });
    vi.spyOn(sessions.chain, "simulateContract").mockResolvedValue({
      request: {},
    } as never);
    const write = vi
      .spyOn(sessions.wallet, "writeContract")
      .mockResolvedValue(zeroHash);
    const finishes: Array<() => void> = [];
    const wait = vi
      .spyOn(sessions.chain, "waitForTransactionReceipt")
      .mockImplementation(
        () =>
          new Promise((resolve) => {
            finishes.push(() => resolve({ status } as never));
          }),
      );
    const events: (string | undefined)[] = [];
    const unsubscribe = subscribePending(() => events.push(pendingAction()));
    try {
      expect(submitBrowserOrder(ui, upgrade, "upgrade:42:1")).toBe(true);
      expect(pendingAction()).toBe("upgrade:42:1");
      expect(submitBrowserOrder(ui, upgrade, "upgrade:42:2")).toBe(true);
      expect(queuedGameActions().some((row) => row.status === "queued")).toBe(
        true,
      );
      await vi.waitFor(() => expect(wait).toHaveBeenCalledTimes(1));
      expect(beginAction("revoke")).toBeUndefined();
      expect(write).toHaveBeenCalledTimes(1);
      finishes[0]();
      await vi.waitFor(() => expect(wait).toHaveBeenCalledTimes(2));
      expect(pendingAction()).toBe("upgrade:42:2");
      finishes[1]();
      await vi.waitFor(() => expect(pendingAction()).toBeUndefined());
      expect(write).toHaveBeenCalledTimes(2);
      expect(queuedGameActions()).toEqual([]);
    } finally {
      unsubscribe();
    }
  },
);

it("cancels a queued upgrade before it is broadcast", async () => {
  const account = privateKeyToAccount(generatePrivateKey());
  sessions.switchSession({ player, world, account, expires: 123 });
  vi.spyOn(sessions, "grantState").mockResolvedValue({
    control: world,
    burner: sessions.session()?.account.address ?? player,
    authorized: true,
    balance: 10n ** 18n,
    expires: 123,
  });
  vi.spyOn(sessions.chain, "simulateContract").mockResolvedValue({
    request: {},
  } as never);
  const write = vi
    .spyOn(sessions.wallet, "writeContract")
    .mockResolvedValue(zeroHash);
  let finish!: () => void;
  vi.spyOn(sessions.chain, "waitForTransactionReceipt").mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = () => resolve({ status: "success" } as never);
      }),
  );
  expect(submitBrowserOrder(ui, upgrade, "upgrade:42:1")).toBe(true);
  expect(submitBrowserOrder(ui, upgrade, "upgrade:42:2")).toBe(true);
  const queued = queuedGameActions().find((row) => row.status === "queued");
  expect(queued).toBeDefined();
  expect(cancelQueuedAction(queued!.id)).toBe(true);
  await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  finish();
  await vi.waitFor(() => expect(pendingAction()).toBeUndefined());
  expect(write).toHaveBeenCalledTimes(1);
  expect(queuedGameActions()).toEqual([]);
});

it("keeps an absolute silver withdrawal and fails it when the planet no longer has enough", async () => {
  const account = privateKeyToAccount(generatePrivateKey());
  sessions.switchSession({ player, world, account, expires: 123 });
  vi.spyOn(sessions, "grantState").mockResolvedValue({
    control: world,
    burner: sessions.session()?.account.address ?? player,
    authorized: true,
    balance: 10n ** 18n,
    expires: 123,
  });
  const write = vi
    .spyOn(sessions.wallet, "writeContract")
    .mockResolvedValue(zeroHash);
  const poorUi = {
    ...ui,
    getPlanetWithId: () => ({ silver: 0.5 }),
  } as unknown as GameUIManager;
  expect(
    submitBrowserOrder(
      poorUi,
      'DARKFOREST_WITHDRAW_SILVER\n{"call":"df__withdrawSilver","planetHash":"42","amount":"1000"}',
    ),
  ).toBe(true);
  await vi.waitFor(() =>
    expect(sessions.getNotice()).toContain("星球资源不足"),
  );
  expect(write).not.toHaveBeenCalled();
  expect(pendingAction()).toBeUndefined();
});
it("unlocks after failed preparation without sending a transaction", async () => {
  const account = privateKeyToAccount(generatePrivateKey());
  sessions.switchSession({ player, world, account, expires: 123 });
  vi.spyOn(sessions, "grantState").mockRejectedValue(new Error("offline"));
  const write = vi
    .spyOn(sessions.wallet, "writeContract")
    .mockResolvedValue(zeroHash);
  submitBrowserOrder(ui, upgrade);
  expect(pendingAction()).toBe("df__upgradePlanet");
  await vi.waitFor(() => expect(pendingAction()).toBeUndefined());
  expect(write).not.toHaveBeenCalled();
});

it("builds BLS session moves with the new assets, ordered Fp2 limbs and encoded cargo", async () => {
  const account = privateKeyToAccount(generatePrivateKey());
  sessions.switchSession({ player, world, account, expires: 123 });
  const blsUI = {
    ...ui,
    getHashConfig: () => ({ bls: true }),
  } as GameUIManager;
  const prove = vi.spyOn(SnarkArgsHelper, "proveCircuit").mockResolvedValue({
    proof: {
      pi_a: ["1", "2", "1"],
      pi_b: [
        ["3", "4"],
        ["5", "6"],
        ["1", "0"],
      ],
      pi_c: ["7", "8", "1"],
    },
    publicSignals: [
      "11",
      "22",
      "13",
      "100000",
      "5",
      "1",
      "2",
      "8192",
      "0",
      "0",
      "100",
    ],
  } as Awaited<ReturnType<typeof SnarkArgsHelper.proveCircuit>>);
  vi.spyOn(sessions, "grantState").mockResolvedValue({
    control: world,
    burner: sessions.session()?.account.address ?? player,
    authorized: true,
    balance: 10n ** 18n,
    expires: 123,
  } as Awaited<ReturnType<typeof sessions.grantState>>);
  const simulated = vi
    .spyOn(sessions.chain, "simulateContract")
    .mockResolvedValue({ request: {} } as never);
  const signed = vi
    .spyOn(sessions.wallet, "writeContract")
    .mockResolvedValue(zeroHash);
  vi.spyOn(sessions.chain, "waitForTransactionReceipt").mockResolvedValue({
    status: "success",
  } as never);
  const estimate = vi
    .spyOn(sessions.chain, "estimateContractGas")
    .mockResolvedValue(2235395n);
  const order = {
    call: "df__moveBls",
    proofSystem: "groth16-bls12-381",
    fromHash: "11",
    toHash: "22",
    artifactId: "33554433",
    population: "30000",
    silver: "3",
    materials: [{ resourceId: 2, amount: "123" }],
    circuit: { x1: "1" },
  };
  const text = "DARKFOREST_MOVE\n" + JSON.stringify(order);
  expect(
    submitBrowserOrder(
      { ...ui, getHashConfig: () => ({ bls: false }) } as GameUIManager,
      text,
    ),
  ).toBe(false);
  expect(submitBrowserOrder(blsUI, text)).toBe(true);
  await vi.waitFor(() => expect(signed).toHaveBeenCalledOnce());
  expect(simulated.mock.calls[0][0].blockTag).toBe("pending");
  expect(estimate.mock.calls[0][0].args).toEqual(
    simulated.mock.calls[0][0].args,
  );
  expect(signed).toHaveBeenCalledWith(
    expect.objectContaining({ gas: 3500000n }),
  );
  expect(prove).toHaveBeenCalledWith(
    order.circuit,
    expect.stringMatching(/bls12-381\/move.wasm$/),
    expect.stringMatching(/bls12-381\/move.zkey$/),
    true,
  );
  const data = simulated.mock.calls[0][0].args?.[2] as `0x${string}`;
  const decoded = decodeFunctionData({ abi: MOVE_SYSTEM_ABI, data });
  expect(decoded.functionName).toBe("moveBls");
  expect(decoded.args?.[0]).toBe(
    "0x" +
      [1, 2, 3, 4, 5, 6, 7, 8]
        .map((n) => String(n).padStart(128, "0"))
        .join(""),
  );
  expect(decoded.args?.slice(2, 6)).toEqual([30000n, 3n, 33554433n, 0n]);
  expect(
    decodeAbiParameters(
      [
        {
          type: "tuple[]",
          components: [{ type: "uint8" }, { type: "uint256" }],
        },
      ],
      decoded.args?.[6] as `0x${string}`,
    ),
  ).toEqual([[[2, 123n]]]);
});

it("explains cargo and energy reverts and leaves room for settlement", () => {
  expect(bufferedGasLimit(3000000n, 3500000n)).toBe(4150000n);
  expect(
    describeOrderError({ shortMessage: "callFrom reverted: 0x7b8217de" }),
  ).toContain("材料不足");
  expect(describeOrderError({ details: "0xb973ef98" })).toContain("银不足");
  expect(describeOrderError({ message: "0xb4560519" })).toContain("能量不足");
  expect(describeOrderError({ message: "0x8c2529c4" })).toContain(
    "不足以抵达目标",
  );
});

it("requires confirmation before delegating clearJunk and never copies on cancel", async () => {
  const account = privateKeyToAccount(generatePrivateKey());
  sessions.switchSession({ player, world, account, expires: 123 });
  const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
  vi.stubGlobal("window", { confirm });
  const auth = vi.spyOn(sessions, "grantState").mockResolvedValue({
    control: world,
    burner: sessions.session()?.account.address ?? player,
    authorized: true,
    balance: 10n ** 18n,
    expires: 123,
  });
  const sim = vi
    .spyOn(sessions.chain, "simulateContract")
    .mockResolvedValue({ request: {} } as never);
  const write = vi
    .spyOn(sessions.wallet, "writeContract")
    .mockResolvedValue(zeroHash);
  vi.spyOn(sessions.chain, "waitForTransactionReceipt").mockResolvedValue({
    status: "success",
  } as never);
  const text =
    'DARKFOREST_CLEAR_JUNK\n{"call":"df__clearJunk","planetHash":"42","ownsPlanet":true,"entryFeeWei":"123"}';
  expect(submitBrowserOrder(ui, text)).toBe(true);
  expect(auth).not.toHaveBeenCalled();
  expect(confirm.mock.calls[0][0]).toContain("放弃所有权");
  expect(submitBrowserOrder(ui, text)).toBe(true);
  await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  const call = sim.mock.calls[0][0];
  expect(call).toMatchObject({
    functionName: "callFrom",
    address: world,
    account,
    value: 123n,
  });
  expect(call.args?.slice(0, 2)).toEqual([player, PLANET_JUNK_SYSTEM_ID]);
  expect(
    decodeFunctionData({
      abi: PLANET_JUNK_SYSTEM_ABI,
      data: call.args?.[2] as `0x${string}`,
    }),
  ).toEqual({ functionName: "clearJunk", args: [42n] });
});

it.each([true, false])("buffers both foundry steps (BLS %s)", async (bls) => {
  const account = privateKeyToAccount(generatePrivateKey());
  sessions.switchSession({ player, world, account, expires: 123 });
  vi.spyOn(sessions, "grantState").mockResolvedValue({
    control: world,
    burner: sessions.session()?.account.address ?? player,
    authorized: true,
    balance: 10n ** 18n,
    expires: 123,
  });
  vi.spyOn(SnarkArgsHelper, "proveCircuit").mockResolvedValue({
    proof: {
      pi_a: ["1", "2", "1"],
      pi_b: [
        ["3", "4"],
        ["5", "6"],
        ["1", "0"],
      ],
      pi_c: ["7", "8", "1"],
    },
    publicSignals: ["11", "18", "1", "2", "8192", "0", "0"],
  } as Awaited<ReturnType<typeof SnarkArgsHelper.proveCircuit>>);
  const sim = vi
    .spyOn(sessions.chain, "simulateContract")
    .mockResolvedValue({ request: {} } as never);
  const estimate = vi
    .spyOn(sessions.chain, "estimateContractGas")
    .mockResolvedValueOnce(511880n)
    .mockResolvedValueOnce(992557n);
  const write = vi
    .spyOn(sessions.wallet, "writeContract")
    .mockResolvedValue(zeroHash);
  vi.spyOn(sessions.chain, "waitForTransactionReceipt").mockResolvedValue({
    status: "success",
  } as never);
  const text =
    "DARKFOREST_FIND_ARTIFACT\n" +
    JSON.stringify({
      call: bls ? "df__findArtifactBls" : "df__findingArtifact",
      phase: "prospect-then-find",
      proofSystem: bls ? "groth16-bls12-381" : undefined,
      planetHash: "11",
      biomebase: "18",
      circuit: { x: "1" },
    });
  expect(
    submitBrowserOrder(
      { ...ui, getHashConfig: () => ({ bls }) } as GameUIManager,
      text,
    ),
  ).toBe(true);
  await vi.waitFor(() => expect(pendingAction()).toBeUndefined());
  expect(sim.mock.calls.map(([c]) => c.blockTag)).toEqual([
    "pending",
    "pending",
  ]);
  expect(estimate.mock.calls.map(([c]) => c.args)).toEqual(
    sim.mock.calls.map(([c]) => c.args),
  );
  expect(write.mock.calls.map(([c]) => c.gas)).toEqual([900000n, 2000000n]);
});

it.each([
  "chargeArtifact",
  "activateArtifact",
  "shutdownArtifact",
  "destroy",
  "destroyBls",
])(
  "routes %s through the authorized device with the correct fee and system",
  async (name) => {
    const account = privateKeyToAccount(generatePrivateKey());
    sessions.switchSession({ player, world, account, expires: 123 });
    const bls = name !== "destroy";
    const impact = name.startsWith("destroy");
    const game = { ...ui, getHashConfig: () => ({ bls }) } as GameUIManager;
    vi.spyOn(SnarkArgsHelper, "proveCircuit").mockResolvedValue({
      proof: {
        pi_a: ["1", "2", "1"],
        pi_b: [
          ["3", "4"],
          ["5", "6"],
          ["1", "0"],
        ],
        pi_c: ["7", "8", "1"],
      },
      publicSignals: ["11", "17", "10", "10", "1", "2", "8192", "0", "0"],
    } as Awaited<ReturnType<typeof SnarkArgsHelper.proveCircuit>>);
    vi.spyOn(sessions, "grantState").mockResolvedValue({
      control: world,
      burner: sessions.session()?.account.address ?? player,
      authorized: true,
      balance: 10n ** 18n,
      expires: 123,
    });
    const sim = vi
      .spyOn(sessions.chain, "simulateContract")
      .mockResolvedValue({ request: {} } as never);
    const write = vi
      .spyOn(sessions.wallet, "writeContract")
      .mockResolvedValue(zeroHash);
    vi.spyOn(sessions.chain, "waitForTransactionReceipt").mockResolvedValue({
      status: "success",
    } as never);
    const input = impact
      ? {
          call: name,
          action: "land",
          namespace: "atf.1",
          system: "ProxySystem",
          valueWei: "0",
          dataKind: "reveal",
          targetHash: "11",
          proofSystem: bls ? "groth16-bls12-381" : undefined,
          circuit: { x: "10" },
        }
      : { call: "df__" + name, valueWei: "123", dataKind: "empty" };
    const text = (patch = {}) =>
      "DARKFOREST_USE_ARTIFACT\n" +
      JSON.stringify({ planetHash: "42", artifactId: "7", ...input, ...patch });
    if (impact) {
      expect(submitBrowserOrder(game, text({ namespace: "atf.6" }))).toBe(
        false,
      );
      expect(submitBrowserOrder(game, text({ valueWei: "1" }))).toBe(false);
    }
    expect(submitBrowserOrder(game, text())).toBe(true);
    await vi.waitFor(() => expect(pendingAction()).toBeUndefined());
    expect(write).toHaveBeenCalledOnce();
    const call = sim.mock.calls[0][0];
    expect(call).toMatchObject({
      functionName: "callFrom",
      account,
      address: world,
      value: impact ? 0n : 123n,
      blockTag: "pending",
    });
    expect(call.args?.slice(0, 2)).toEqual([
      player,
      impact ? PINK_BOMB_SYSTEM_ID : ARTIFACT_SYSTEM_ID,
    ]);
    const data = call.args?.[2] as `0x${string}`;
    const decoded = decodeFunctionData({
      abi: impact ? PINK_BOMB_SYSTEM_ABI : ARTIFACT_SYSTEM_ABI,
      data,
    });
    expect(decoded.functionName).toBe(name);
    if (impact) {
      expect(data.slice(0, 10)).toBe(bls ? "0xf52b85bd" : "0x36e0928f");
      expect(decoded.args?.[0]).toBe(7n);
      expect(decoded.args?.[2]).toMatchObject({ planetHash: 11n });
    } else expect(decoded.args?.slice(0, 2)).toEqual([42n, 7n]);
  },
);

const pairedBombImpact = {
  call: "destroyBls",
  action: "land",
  namespace: "atf.1",
  system: "ProxySystem",
  valueWei: "0",
  dataKind: "reveal",
  targetHash: "11",
  proofSystem: "groth16-bls12-381",
  planetHash: "42",
  artifactId: "7",
  circuit: { x: "10" },
} as Partial<Order>;

it.each([false, true])(
  "dispatches a paired BLS bomb impact with zero value (cached: %s)",
  async (cached) => {
    const account = privateKeyToAccount(generatePrivateKey());
    sessions.switchSession({ player, world, account, expires: 123 });
    const prove = vi.spyOn(SnarkArgsHelper, "proveCircuit").mockResolvedValue({
      proof: {
        pi_a: ["1", "2", "1"],
        pi_b: [
          ["3", "4"],
          ["5", "6"],
          ["1", "0"],
        ],
        pi_c: ["7", "8", "1"],
      },
      publicSignals: ["11", "17", "10", "10", "1", "2", "8192", "0", "0"],
    } as Awaited<ReturnType<typeof SnarkArgsHelper.proveCircuit>>);
    vi.spyOn(sessions, "grantState").mockResolvedValue({
      control: world,
      burner: sessions.session()?.account.address ?? player,
      authorized: true,
      balance: 10n ** 18n,
      expires: 123,
    });
    const simulation = vi
      .spyOn(sessions.chain, "simulateContract")
      .mockResolvedValue({ request: {} } as never);
    const write = vi
      .spyOn(sessions.wallet, "writeContract")
      .mockResolvedValue(zeroHash);
    const record = vi
      .spyOn(history, "waitForAction")
      .mockResolvedValue({ status: "success" } as never);

    const impact = pairedBombImpact as Order;
    const order: Order = cached ? { ...impact, impactProof: "cached" } : impact;
    if (cached) {
      await expect(agentOrder(order, () => true)).rejects.toThrow("尚未准备");
      await expect(
        agentOrder({ ...impact, impactProof: "prepare" }, () => true),
      ).resolves.toBe("prepared");
      expect(write).not.toHaveBeenCalled();
      await expect(
        agentOrder({ ...order, artifactId: "8" }, () => true),
      ).rejects.toThrow("尚未准备");
    }
    await expect(agentOrder(order, () => true)).resolves.toBe(zeroHash);
    expect(prove).toHaveBeenCalledOnce();
    if (cached)
      await expect(agentOrder(order, () => true)).rejects.toThrow("尚未准备");
    expect(simulation).toHaveBeenCalledOnce();
    const call = simulation.mock.calls[0][0];
    expect(call).toMatchObject({
      functionName: "callFrom",
      account,
      address: world,
      value: 0n,
      blockTag: "pending",
    });
    expect(call.args?.slice(0, 2)).toEqual([player, PINK_BOMB_SYSTEM_ID]);
    const decoded = decodeFunctionData({
      abi: PINK_BOMB_SYSTEM_ABI,
      data: call.args?.[2] as `0x${string}`,
    });
    expect(decoded.functionName).toBe("destroyBls");
    expect(decoded.args?.[0]).toBe(7n);
    expect(decoded.args?.[2]).toMatchObject({ planetHash: 11n });
    expect(write).toHaveBeenCalledOnce();
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ player, world }),
      expect.objectContaining({ action: "land-bomb", source: "agent" }),
    );
  },
);

it.each([
  { call: "df__destroyBls" },
  { call: "destroy" },
  { namespace: "atf.6" },
  { system: "ArtifactSystem" },
  { action: "activate" },
  { entryFeeWei: "1" },
  { valueWei: "1" },
  { artifactId: "4294967296" },
  { targetHash: "invalid" },
  { proofSystem: undefined },
])(
  "rejects a paired Agent bomb impact with invalid parameters %o",
  async (patch) => {
    sessions.switchSession({
      player,
      world,
      account: privateKeyToAccount(generatePrivateKey()),
      expires: 123,
    });
    const simulate = vi.spyOn(sessions.chain, "simulateContract");
    await expect(
      agentOrder({ ...pairedBombImpact, ...patch } as Order, () => true),
    ).rejects.toThrow("落点参数无效");
    expect(simulate).not.toHaveBeenCalled();
    expect(pendingAction()).toBeUndefined();
  },
);

it("stops cancellation at the wallet handoff and records the hash before the receipt", async () => {
  const release = Promise.withResolvers<void>();
  const broadcast = Promise.withResolvers<void>();
  const sent = vi.spyOn(history, "recordSubmittedAction");
  const confirmed = vi.spyOn(history, "recordConfirmedAction");
  const send: gameSigner.GameSigner["send"] = async (
    _to,
    _data,
    _value,
    options,
  ) => {
    options?.beforeSubmit?.();
    await broadcast.promise;
    options?.onBroadcast?.(zeroHash);
    await release.promise;
    return zeroHash;
  };
  vi.spyOn(gameSigner, "openGameSigner").mockReturnValue({
    approveToken: vi.fn(),
    sign: vi.fn(),
    send,
    close: vi.fn(),
  });
  try {
    submitBrowserOrder(ui, upgrade);
    await vi.waitFor(() =>
      expect(queuedGameActions()[0]?.status).toBe("submitting"),
    );
    const item = queuedGameActions()[0];
    expect(cancelQueuedAction(item.id)).toBe(false);
    broadcast.resolve();
    await vi.waitFor(() => expect(sent).toHaveBeenCalledOnce());
    expect(queuedGameActions()).toEqual([]);
    expect(cancelQueuedAction(item.id)).toBe(false);
    expect(confirmed).not.toHaveBeenCalled();
    expect(pendingAction()).toBeDefined();
  } finally {
    broadcast.resolve();
    release.resolve();
    await vi.waitFor(() => expect(pendingAction()).toBeUndefined());
  }
  expect(confirmed).toHaveBeenCalledOnce();
});

it("discards preparation and queued calls when leaving without dropping another game's queue", async () => {
  const gate = Promise.withResolvers<void>();
  const sent = vi.fn();
  const send: gameSigner.GameSigner["send"] = async (
    _to,
    _data,
    _value,
    options,
  ) => {
    await gate.promise;
    options?.beforeSubmit?.();
    sent();
    options?.onBroadcast?.(zeroHash);
    return zeroHash;
  };
  vi.spyOn(gameSigner, "openGameSigner").mockReturnValue({
    approveToken: vi.fn(),
    sign: vi.fn(),
    send,
    close: vi.fn(),
  });
  submitBrowserOrder(ui, upgrade);
  submitBrowserOrder(ui, upgrade);
  const nextUI = { ...ui } as GameUIManager;
  submitBrowserOrder(nextUI, upgrade);
  detachQueuedOrders(ui);
  expect(queuedGameActions()).toHaveLength(1);
  gate.resolve();
  await vi.waitFor(() => expect(pendingAction()).toBeUndefined());
  expect(sent).toHaveBeenCalledOnce();
  expect(queuedGameActions()).toEqual([]);
});

it("keeps a submitted transaction pending on exit and never runs the follow-up leg", async () => {
  const gate = Promise.withResolvers<void>();
  const send = vi.fn<gameSigner.GameSigner["send"]>(
    async (_to, _data, _value, options) => {
      options?.beforeSubmit?.();
      options?.onBroadcast?.(zeroHash);
      await gate.promise;
      return zeroHash;
    },
  );
  vi.spyOn(gameSigner, "openGameSigner").mockReturnValue({
    approveToken: vi.fn(),
    sign: vi.fn(),
    send,
    close: vi.fn(),
  });
  const game = { ...ui, getHashConfig: () => ({ bls: true }) } as GameUIManager;
  const text =
    "DARKFOREST_FIND_ARTIFACT\n" +
    JSON.stringify({
      call: "df__findArtifactBls",
      phase: "prospect-then-find",
      proofSystem: "groth16-bls12-381",
      planetHash: "11",
      biomebase: "18",
      circuit: { x: "1" },
    });
  submitBrowserOrder(game, text);
  await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
  submitBrowserOrder(game, upgrade);
  detachQueuedOrders(game);
  expect(queuedGameActions()).toEqual([]);
  expect(pendingAction()).toBeDefined();
  gate.resolve();
  await vi.waitFor(() => expect(pendingAction()).toBeUndefined());
  expect(send).toHaveBeenCalledOnce();
});
