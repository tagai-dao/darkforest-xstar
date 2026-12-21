import { describe, it, expect, vi } from "vitest";
import { zeroAddress, type PublicClient } from "viem";
import { bsc } from "viem/chains";
import { readMarket, marketSplit } from "./artifactMarket";

const addr = (i: number) =>
  ("0x" + String(i).padStart(40, "0")) as `0x${string}`;
const [w, n, m, t, p] = [1, 2, 3, 4, 5].map(addr);
function client(missing = false, inventory = false, count = 1) {
  const ids = Array.from(
    { length: Math.min(count, 10) },
    (_, i) => 42n + BigInt(i),
  );
  const multicall = vi
    .fn()
    .mockResolvedValueOnce([[n], [zeroAddress + t.slice(2)]])
    .mockResolvedValueOnce([m, w])
    .mockResolvedValueOnce([n, t, BigInt(count), false, 725])
    .mockResolvedValueOnce(ids)
    .mockResolvedValueOnce(
      ids.flatMap(() => [
        [6, 5, 1],
        missing ? undefined : 300n,
        inventory ? [zeroAddress, 0n, 0n] : [p, 100n, 4n],
      ]),
    );
  const rpc = {
    chain: bsc,
    getBlock: async () => ({ number: 139799086n, timestamp: 100n }),
    multicall,
  } as unknown as PublicClient;
  return { rpc, multicall };
}
describe("season market snapshot", () => {
  it("calculates seller proceeds at the live market rate with integer rounding", async () => {
    const { rpc } = client();
    const { burnBps } = await readMarket(rpc, w, p, false, 0);
    expect(burnBps).toBe(725);
    expect(marketSplit(10000n, burnBps)).toEqual({
      burn: 725n,
      proceeds: 9275n,
    });
    expect(marketSplit(100n, 725)).toEqual({ burn: 7n, proceeds: 93n });
    expect(marketSplit(100n, 0).burn).toBe(0n);
    expect(marketSplit(100n, 10000).proceeds).toBe(0n);
    expect(() => marketSplit(100n, 10001)).toThrow();
  });
  it.each([true, false])(
    "pins all calls for inventory=%s",
    async (inventory) => {
      const { rpc, multicall } = client(false, inventory);
      expect(
        (await readMarket(rpc, w, p, inventory, 0)).rows[0].available,
      ).toBe(300n);
      const calls = multicall.mock.calls.map(([q]) => {
        expect(q).toMatchObject({
          multicallAddress: bsc.contracts.multicall3.address,
          blockNumber: 139799086n,
          allowFailure: false,
        });
        return q.contracts.map(
          (c: { address: string; functionName: string; args: unknown[] }) => [
            c.address,
            c.functionName,
            c.args ?? [],
          ],
        );
      });
      expect(calls).toEqual([
        [
          [
            w,
            "getRecord",
            [
              "0x7462646600000000000000000000000041727469666163744e46540000000000",
              [],
            ],
          ],
          [
            w,
            "getRecord",
            [
              "0x7462646600000000000000000000000044465853746172436f6e666967000000",
              [],
            ],
          ],
        ],
        [
          [n, "market", []],
          [n, "seasonWorld", []],
        ],
        [
          [m, "collection", []],
          [m, "paymentToken", []],
          inventory ? [n, "balanceOf", [p]] : [m, "listingCount", []],
          [w, "df__gameEnded", []],
          [m, "burnBps", []],
        ],
        [
          inventory
            ? [n, "tokenOfOwnerByIndex", [p, 0n]]
            : [m, "listingAt", [0n]],
        ],
        [
          [n, "getArtifact", [42n]],
          [n, "depositAvailableAt", [42n]],
          [m, "listings", [42n]],
        ],
      ]);
    },
  );
  it("requests only ten active listings for the homepage at a single block", async () => {
    const { rpc, multicall } = client(false, false, 17);
    const result = await readMarket(rpc, w, zeroAddress, false, 0, 10);
    expect(result.rows).toHaveLength(10);
    const ids = Array.from({ length: 10 }, (_, i) => BigInt(i));
    expect(multicall).toHaveBeenCalledTimes(5);
    for (const [q] of multicall.mock.calls)
      expect(q).toMatchObject({
        multicallAddress: bsc.contracts.multicall3.address,
        blockNumber: 139799086n,
        allowFailure: false,
      });
    expect(multicall.mock.calls[3][0].contracts).toMatchObject(
      ids.map((i) => ({ address: m, functionName: "listingAt", args: [i] })),
    );
    expect(multicall.mock.calls[4][0].contracts).toMatchObject(
      ids.flatMap((i) =>
        ["getArtifact", "depositAvailableAt", "listings"].map((fn) => ({
          address: fn === "listings" ? m : n,
          functionName: fn,
          args: [i + 42n],
        })),
      ),
    );
  });
  it("allows visitors to browse but never loads a zero-address inventory", async () => {
    const { rpc } = client();
    expect((await readMarket(rpc, w, zeroAddress, false, 0)).rows[0].id).toBe(
      42n,
    );
    await expect(
      readMarket(client().rpc, w, zeroAddress, true, 0),
    ).rejects.toThrow("Missing wallet");
  });
  it("rejects partial pages", async () => {
    await expect(
      readMarket(client(true).rpc, w, p, false, 0),
    ).rejects.toThrow();
  });
});
