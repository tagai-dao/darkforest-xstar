import { resourceToHex } from "@latticexyz/common";
import {
  decodeFunctionData,
  type Hex,
  padHex,
  parseAbi,
  parseEther,
  toHex,
  zeroAddress,
  zeroHash,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bsc } from "viem/chains";
import { afterEach, expect, it, vi } from "vitest";

import runtime from "../../../../contracts/script/multicall3.bytecode?raw";
import { proxyMinimum, proxyTopUp } from "./proxyFunding";
import { bindProxyBurner, chain, wallet } from "./session";

const scope = { world: toHex(1, { size: 20 }), player: toHex(2, { size: 20 }) };
const account = privateKeyToAccount(toHex(456789n, { size: 32 }));
const proxy = account.address;
const blockNumber = 44n;
const multicallAddress = bsc.contracts.multicall3.address;
const row = (table: string, key?: Hex) =>
  expect.objectContaining({
    address: scope.world,
    functionName: "getRecord",
    args: [
      resourceToHex({ type: "table", namespace: "df", name: table }),
      key ? [padHex(key)] : [],
    ],
  });
const native = (address: Hex) =>
  expect.objectContaining({
    address: multicallAddress,
    functionName: "getEthBalance",
    args: [address],
  });
const profile = (address: Hex) => [address + "00000001" + "00".repeat(8)];
const emptyPlayer = [zeroHash];
function fixture({
  mainBalance = parseEther("0.013"),
  balance = 0n,
  owner = zeroAddress as Hex,
  ended = false,
  paused = false,
  registered = true,
} = {}) {
  vi.spyOn(chain, "getChainId").mockResolvedValue(chain.chain.id);
  vi.spyOn(chain, "getBlock").mockResolvedValue({
    number: blockNumber,
    timestamp: 1000n,
  } as never);
  vi.spyOn(chain, "getCode").mockResolvedValue(runtime.trim() as Hex);
  const nonce = vi.spyOn(chain, "getTransactionCount").mockResolvedValue(4);
  const calls = vi
    .spyOn(chain, "multicall")
    .mockResolvedValueOnce([
      ended,
      [toHex(Number(paused), { size: 25 })],
      registered ? profile(scope.player) : emptyPlayer,
      emptyPlayer,
      [owner],
      balance,
      mainBalance,
    ] as never)
    .mockResolvedValueOnce([profile(proxy), proxyTopUp, 1n] as never);
  const events: string[] = [];
  const consent = vi
    .spyOn(wallet, "writeContract")
    .mockImplementation(async () => {
      events.push("consent");
      return zeroHash;
    });
  vi.spyOn(chain, "waitForTransactionReceipt").mockImplementation(async () => {
    events.push("confirmed");
    return { status: "success" } as never;
  });
  const send = vi.fn(
    async (to: Hex, data: Hex, _value?: bigint, _options?: unknown) => {
      if (to === scope.world) {
        expect(
          decodeFunctionData({
            abi: parseAbi(["function df__changeBurnerWallet(address)"]),
            data,
          }).args,
        ).toEqual([proxy]);
        events.push("bind");
      } else events.push("fund");
      return zeroHash;
    },
  );
  return { send, consent, calls, nonce, events };
}
afterEach(() => vi.restoreAllMocks());

it("funds only the local key, waits for consent and checks the new burner after binding", async () => {
  const mock = fixture();
  const state = await bindProxyBurner(scope, account, mock);
  expect(state.authorized).toBe(true);
  expect(mock.events).toEqual(["fund", "consent", "confirmed", "bind"]);
  expect(mock.calls).toHaveBeenNthCalledWith(1, {
    blockNumber,
    multicallAddress,
    allowFailure: false,
    batchSize: 0,
    contracts: [
      expect.objectContaining({
        address: scope.world,
        functionName: "df__gameEnded",
      }),
      row("Ticker"),
      row("Player", scope.player),
      row("Player", proxy),
      row("BurnerToPlayer", proxy),
      native(proxy),
      native(scope.player),
    ],
  });
  expect(mock.calls).toHaveBeenCalledTimes(2);
  expect(mock.send).toHaveBeenNthCalledWith(
    1,
    proxy,
    "0x",
    parseEther("0.01"),
    {
      funding: {
        nonce: 4,
        expires: 1300,
        signature: expect.stringMatching(/^0x[0-9a-f]{130}$/i),
      },
    },
  );
  expect(mock.consent).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      address: scope.world,
      account,
      functionName: "df__authorizeBurnerFor",
      args: [scope.player],
    }),
  );
});
it.each([
  { mainBalance: 0n },
  { mainBalance: parseEther("0.008") },
  { mainBalance: proxyTopUp },
  { ended: true },
  { paused: true },
  { owner: scope.player },
  { registered: false },
])("does not initiate transfers or consent for %o", async (options) => {
  const mock = fixture(options);
  await expect(bindProxyBurner(scope, account, mock)).rejects.toThrow();
  expect(mock.send).not.toHaveBeenCalled();
  expect(mock.nonce).not.toHaveBeenCalled();
  expect(mock.consent).not.toHaveBeenCalled();
});
it("keeps the proxy idle until funding is confirmed and stops on rejection", async () => {
  const mock = fixture();
  let rejectTransfer!: (err: Error) => void;
  mock.send.mockReturnValueOnce(
    new Promise((_resolve, reject) => {
      rejectTransfer = reject;
    }),
  );
  const pending = bindProxyBurner(scope, account, mock, "replace");
  await vi.waitFor(() => expect(mock.send).toHaveBeenCalledOnce());
  expect(mock.consent).not.toHaveBeenCalled();
  rejectTransfer(Error("取消"));
  await expect(pending).rejects.toThrow("取消");
  expect(mock.consent).not.toHaveBeenCalled();
  expect(mock.send).toHaveBeenCalledOnce();
});
it("skips repeated funding for a sufficiently funded proxy and leaves unregistered binding to registration", async () => {
  const mock = fixture({ balance: proxyMinimum, registered: false });
  await bindProxyBurner(scope, account, mock, "spawn");
  expect(mock.events).toEqual(["consent", "confirmed"]);
  expect(mock.nonce).not.toHaveBeenCalled();
  expect(mock.calls).toHaveBeenCalledOnce();
});
