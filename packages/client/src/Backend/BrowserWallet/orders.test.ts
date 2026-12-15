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
