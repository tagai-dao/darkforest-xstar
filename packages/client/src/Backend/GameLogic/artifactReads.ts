import { type Address, parseAbi, type PublicClient } from "viem";

const nftAbi = parseAbi([
  "function balanceOf(address owner) view returns (uint256)",
  "function totalSupply() view returns (uint256)",
  "function tokenOfOwnerByIndex(address owner,uint256 index) view returns (uint256)",
  "function tokenByIndex(uint256 index) view returns (uint256)",
  "function getArtifact(uint256 id) view returns (uint8 index,uint8 rarity,uint8 biome)",
  "function tokenURI(uint256 id) view returns (string)",
]);
const finalAbi = parseAbi([
  "function df__finalArtifactOwner(uint256 planetHash,uint256 artifactId) view returns(address)",
]);

async function pinned(client: PublicClient) {
  const blockNumber = await client.getBlockNumber({ cacheTime: 0 });
  const mc = client.chain?.contracts?.multicall3;
  if (!mc || BigInt(mc.blockCreated ?? 0) > blockNumber)
    throw Error("Multicall3 unavailable for artifacts");
  return {
    blockNumber,
    multicallAddress: mc.address,
    allowFailure: false,
    batchSize: 0,
  } as const;
}

function requireRows<T>(values: readonly T[], count: number): readonly T[] {
  if (values.length !== count || values.some((value) => value == null))
    throw Error("Incomplete artifact snapshot");
  return values;
}

// Wallet import and the optional collection inspector share a single snapshot per request.
// Limit both calldata and response size, especially for ERC-721 metadata.
export async function readCollection(
  client: PublicClient,
  address: Address,
  owner?: Address,
) {
  const snapshot = await pinned(client);
  const [count] = await client.multicall({
    ...snapshot,
    contracts: [
      owner
        ? ({
            address,
            abi: nftAbi,
            functionName: "balanceOf",
            args: [owner],
          } as const)
        : ({ address, abi: nftAbi, functionName: "totalSupply" } as const),
    ],
  });
  if (typeof count !== "bigint" || count < 0n || count > 0xffffffffn)
    throw Error("Invalid artifact count");
  const results: {
    id: bigint;
    index: number;
    rarity: number;
    biome: number;
    uri?: string;
  }[] = [];
  const seen = new Set<bigint>();
  const size = owner ? 48 : 8;
  for (let start = 0; start < Number(count); start += size) {
    const positions = Array.from(
      { length: Math.min(size, Number(count) - start) },
      (_, i) => BigInt(start + i),
    );
    const ids = requireRows(
      await client.multicall({
        ...snapshot,
        contracts: positions.map((position) =>
          owner
            ? ({
                address,
                abi: nftAbi,
                functionName: "tokenOfOwnerByIndex",
                args: [owner, position],
              } as const)
            : ({
                address,
                abi: nftAbi,
                functionName: "tokenByIndex",
                args: [position],
              } as const),
        ),
      }),
      positions.length,
    );
    for (const id of ids) {
      if (typeof id !== "bigint" || seen.has(id))
        throw Error("Invalid artifact inventory");
      seen.add(id);
    }
    const data = requireRows(
      await client.multicall({
        ...snapshot,
        contracts: ids.map(
          (id) =>
            ({
              address,
              abi: nftAbi,
              functionName: "getArtifact",
              args: [id],
            }) as const,
        ),
      }),
      ids.length,
    );
    const urls = owner
      ? undefined
      : requireRows(
          await client.multicall({
            ...snapshot,
            contracts: ids.map(
              (id) =>
                ({
                  address,
                  abi: nftAbi,
                  functionName: "tokenURI",
                  args: [id],
                }) as const,
            ),
          }),
          ids.length,
        );
    ids.forEach((id, i) => {
      const [index, rarity, biome] = data[i];
      if ([index, rarity, biome].some((field) => !Number.isInteger(field)))
        throw Error("Incomplete artifact metadata");
      results.push({ id, index, rarity, biome, uri: urls?.[i] });
    });
  }
  return results;
}

export type ArtifactPosition = { artifactId: bigint; planetHash: bigint };
export async function readFinalArtifactOwners(
  client: PublicClient,
  world: Address,
  positions: ArtifactPosition[],
) {
  if (!positions.length) return [];
  const snapshot = await pinned(client);
  const result: Address[] = [];
  // A single view can settle up to 30 arrivals in memory. Bound aggregate gas.
  for (let start = 0; start < positions.length; start += 4) {
    const slice = positions.slice(start, start + 4);
    const rows = await client.multicall({
      ...snapshot,
      contracts: slice.map(
        ({ planetHash, artifactId }) =>
          ({
            address: world,
            abi: finalAbi,
            functionName: "df__finalArtifactOwner",
            args: [planetHash, artifactId],
          }) as const,
      ),
    });
    result.push(...requireRows(rows, slice.length));
  }
  return result;
}
