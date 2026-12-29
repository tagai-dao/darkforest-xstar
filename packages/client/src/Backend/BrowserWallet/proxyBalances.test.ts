import { type Hex, toHex } from "viem";
import { bsc } from "viem/chains";
import { afterEach, expect, it, vi } from "vitest";

import runtime from "../../../../contracts/script/multicall3.bytecode?raw";
import { proxyBalances } from "./proxyGas";
import { chain } from "./session";

vi.mock("./tagai", () => ({ identity: () => undefined, roundWorld: "0x1234" }));
afterEach(() => vi.restoreAllMocks());

it("reads proxy balances in address order via verified Multicall3 at one block for every slice", async () => {
  const addresses = Array.from({ length: 65 }, (_, i) =>
    toHex(i + 1, { size: 20 }),
  );
  const balances = addresses.map((_, i) => BigInt(i));
  const multicallAddress = bsc.contracts.multicall3.address;
  vi.spyOn(chain, "getChainId").mockResolvedValue(chain.chain.id);
  vi.spyOn(chain, "getBlockNumber").mockResolvedValue(52n);
  vi.spyOn(chain, "getCode").mockResolvedValue(runtime.trim() as Hex);
  const calls = vi
    .spyOn(chain, "multicall")
    .mockResolvedValueOnce(balances.slice(0, 64) as never)
    .mockResolvedValueOnce(balances.slice(64) as never);
  expect(await proxyBalances(addresses)).toEqual(
    addresses.map((delegate, i) => ({ delegate, balance: balances[i] })),
  );
  expect(calls.mock.calls).toEqual(
    [addresses.slice(0, 64), addresses.slice(64)].map((slice) => [
      {
        blockNumber: 52n,
        multicallAddress,
        allowFailure: false,
        batchSize: 0,
        contracts: slice.map((addr) =>
          expect.objectContaining({
            address: multicallAddress,
            functionName: "getEthBalance",
            args: [addr],
          }),
        ),
      },
    ]),
  );
  calls.mockResolvedValueOnce([] as never);
  await expect(proxyBalances([addresses[0]])).rejects.toThrow("暂时无法读取");
});
