import { pendingAction, subscribePending, beginAction } from "./pending";
import { afterEach, expect, it, vi } from "vitest";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { getAddress, zeroHash } from "viem";
import type { GameUIManager } from "../GameLogic/GameUIManager";
import { submitBrowserOrder } from "./orders";
import * as sessions from "./session";

const player = getAddress("0x1111111111111111111111111111111111111111");
const world = getAddress("0x2222222222222222222222222222222222222222");
const ui = {
  getAccount: () => player,
  getContractAddress: () => world,
} as GameUIManager;
const upgrade =
  'DARKFOREST_UPGRADE\n{"call":"df__upgradePlanet","planetHash":"42","rangeTimes":1,"speedTimes":0,"defenseTimes":0,"entryFeeWei":"123"}';
afterEach(() => {
  sessions.switchSession();
  vi.restoreAllMocks();
});
it("routes eligible orders only from a matching, unlocked device through World.callFrom", async () => {
  expect(submitBrowserOrder(ui, upgrade)).toBe(false);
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
      'DARKFOREST_MOVE\n{"call":"df__move","artifactId":"7","population":"200"}',
    ),
  ).toBe(false);
  vi.spyOn(sessions, "grantState").mockResolvedValue({
    control: world,
    authorized: true,
    balance: 999n,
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
  expect(simulated).toHaveBeenCalledWith(
    expect.objectContaining({
      address: world,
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
] as const)(
  "emits a confirmed %s animation for the current player",
  async (name, material, points) => {
    const account = privateKeyToAccount(generatePrivateKey());
    sessions.switchSession({ player, world, account, expires: 123 });
    vi.spyOn(sessions, "grantState").mockResolvedValue({
      control: world,
      authorized: true,
      balance: 1n,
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
            amount: 1000n,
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
  "locks synchronously until a %s receipt, even on repeated clicks",
  async (status) => {
    const account = privateKeyToAccount(generatePrivateKey());
    sessions.switchSession({ player, world, account, expires: 123 });
    vi.spyOn(sessions, "grantState").mockResolvedValue({
      control: world,
      authorized: true,
      balance: 1n,
      expires: 123,
    });
    vi.spyOn(sessions.chain, "simulateContract").mockResolvedValue({
      request: {},
    } as never);
    const write = vi
      .spyOn(sessions.wallet, "writeContract")
      .mockResolvedValue(zeroHash);
    let finish!: () => void;
    const wait = vi
      .spyOn(sessions.chain, "waitForTransactionReceipt")
      .mockImplementation(
        () =>
          new Promise((resolve) => {
            finish = () => resolve({ status } as never);
          }),
      );
    const events: (string | undefined)[] = [];
    const unsubscribe = subscribePending(() => events.push(pendingAction()));
    try {
      expect(submitBrowserOrder(ui, upgrade, "upgrade:42:1")).toBe(true);
      expect(pendingAction()).toBe("upgrade:42:1");
      expect(submitBrowserOrder(ui, upgrade, "upgrade:42:1")).toBe(true);
      await vi.waitFor(() => expect(wait).toHaveBeenCalledTimes(1));
      expect(beginAction("revoke")).toBeUndefined();
      expect(submitBrowserOrder(ui, upgrade, "upgrade:42:2")).toBe(true);
      expect(pendingAction()).toBe("upgrade:42:1");
      finish();
      await vi.waitFor(() => expect(pendingAction()).toBeUndefined());
      expect(events).toEqual(["upgrade:42:1", undefined]);
      expect(write).toHaveBeenCalledTimes(1);
    } finally {
      unsubscribe();
    }
  },
);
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
