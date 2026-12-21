import { type PublicClient, zeroAddress } from "viem";
import { bsc } from "viem/chains";
import { describe, expect, it, vi } from "vitest";

import { readCollection, readFinalArtifactOwners } from "./artifactReads";

const nft = "0x0000000000000000000000000000000000000001";
const wallet = "0x0000000000000000000000000000000000000002";
const world = "0x0000000000000000000000000000000000000003";
const blockNumber = 140000000n;
function snapshot() {
  const getBlockNumber = vi.fn().mockResolvedValue(blockNumber);
  const multicall = vi.fn();
  const client = {
    chain: bsc,
    getBlockNumber,
    multicall,
  } as unknown as PublicClient;
  return { client, getBlockNumber, multicall };
}
function verify(mock: ReturnType<typeof snapshot>, expected: unknown[]) {
  expect(mock.getBlockNumber).toHaveBeenCalledTimes(1);
  expect(
    mock.multicall.mock.calls.map(([options]) => {
      expect(options).toMatchObject({
        blockNumber,
        multicallAddress: bsc.contracts.multicall3.address,
        allowFailure: false,
      });
      return options.contracts.map(
        (c: { address: string; functionName: string; args?: unknown[] }) => [
          c.address,
          c.functionName,
          c.args ?? [],
        ],
      );
    }),
  ).toEqual(expected);
}
describe("artifact snapshots", () => {
  it("pins wallet inventory and metadata to the same block and keeps token order", async () => {
    const mock = snapshot();
    mock.multicall
      .mockResolvedValueOnce([2n])
      .mockResolvedValueOnce([32n, 11n])
      .mockResolvedValueOnce([
        [4, 1, 7],
        [5, 2, 6],
      ]);
    const artifacts = await readCollection(mock.client, nft, wallet);
    expect(artifacts.map(({ id, index }) => [id, index])).toEqual([
      [32n, 4],
      [11n, 5],
    ]);
    verify(mock, [
      [[nft, "balanceOf", [wallet]]],
      [
        [nft, "tokenOfOwnerByIndex", [wallet, 0n]],
        [nft, "tokenOfOwnerByIndex", [wallet, 1n]],
      ],
      [
        [nft, "getArtifact", [32n]],
        [nft, "getArtifact", [11n]],
      ],
    ]);
  });
  it("pins token URIs for the collection inspector", async () => {
    const mock = snapshot();
    mock.multicall
      .mockResolvedValueOnce([1n])
      .mockResolvedValueOnce([17n])
      .mockResolvedValueOnce([[5, 1, 2]])
      .mockResolvedValueOnce(["data:..."]);
    expect((await readCollection(mock.client, nft))[0].uri).toBe("data:...");
    verify(mock, [
      [[nft, "totalSupply", []]],
      [[nft, "tokenByIndex", [0n]]],
      [[nft, "getArtifact", [17n]]],
      [[nft, "tokenURI", [17n]]],
    ]);
  });
  it("rejects the whole inventory on a missing row", async () => {
    const mock = snapshot();
    mock.multicall.mockResolvedValueOnce([2n]).mockResolvedValueOnce([1n]);
    await expect(readCollection(mock.client, nft, wallet)).rejects.toThrow(
      "Incomplete",
    );
    expect(mock.multicall).toHaveBeenCalledTimes(2);
  });
  it("uses the World at the same block for every settlement shard", async () => {
    const positions = [1n, 3n, 4n, 6n, 7n].map((artifactId) => ({
      artifactId,
      planetHash: 100n + artifactId,
    }));
    const mock = snapshot();
    const rows = [wallet, zeroAddress, world, zeroAddress, wallet];
    mock.multicall
      .mockResolvedValueOnce(rows.slice(0, 4))
      .mockResolvedValueOnce(rows.slice(4));
    expect(
      await readFinalArtifactOwners(mock.client, world, positions),
    ).toEqual(rows);
    const calls = positions.map(({ planetHash, artifactId }) => [
      world,
      "df__finalArtifactOwner",
      [planetHash, artifactId],
    ]);
    verify(mock, [calls.slice(0, 4), calls.slice(4)]);
  });
  it("reports failures instead of issuing individual calls", async () => {
    const mock = snapshot();
    mock.multicall.mockRejectedValueOnce(Error("aggregate failed"));
    await expect(
      readFinalArtifactOwners(mock.client, world, [
        { planetHash: 20n, artifactId: 33n },
      ]),
    ).rejects.toThrow("aggregate failed");
    expect(mock.multicall).toHaveBeenCalledTimes(1);
  });
});
