import { resourceToHex } from "@latticexyz/common";
import {
  getAddress,
  parseAbi,
  sliceHex,
  zeroAddress,
  type Address,
  type PublicClient,
} from "viem";

const abi = parseAbi([
  "function getRecord(bytes32,bytes32[]) view returns(bytes,bytes32,bytes)",
  "function df__gameEnded() view returns(bool)",
  "function market() view returns(address)",
  "function seasonWorld() view returns(address)",
  "function paymentToken() view returns(address)",
  "function collection() view returns(address)",
  "function burnBps() view returns(uint16)",
  "function listingCount() view returns(uint256)",
  "function listingAt(uint256) view returns(uint256)",
  "function listings(uint256) view returns(address,uint256,uint256)",
  "function balanceOf(address) view returns(uint256)",
  "function tokenOfOwnerByIndex(address,uint256) view returns(uint256)",
  "function getArtifact(uint256) view returns(uint8,uint8,uint8)",
  "function depositAvailableAt(uint256) view returns(uint256)",
]);
export const PAGE_SIZE = 12;

export function marketSplit(price: bigint, burnBps: number) {
  if (!Number.isInteger(burnBps) || burnBps < 0 || burnBps > 10000)
    throw Error("Invalid market burn rate");
  const burn = (price * BigInt(burnBps)) / 10000n;
  return { burn, proceeds: price - burn };
}
export type Offer = {
  id: bigint;
  index: number;
  rarity: number;
  available: bigint;
  seller?: Address;
  price?: bigint;
  nonce?: bigint;
};
export async function readMarket(
  client: PublicClient,
  world: Address,
  owner: Address,
  inventory: boolean,
  page: number,
  pageSize = PAGE_SIZE,
) {
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > PAGE_SIZE)
    throw Error("Invalid market page size");
  const { number: blockNumber, timestamp } = await client.getBlock({
    blockTag: "latest",
  });
  const mc = client.chain?.contracts?.multicall3;
  if (
    !mc ||
    mc.address.toLowerCase() !== "0xca11bde05977b3631167028862be2a173976ca11" ||
    BigInt(mc.blockCreated ?? 0) > blockNumber
  )
    throw Error("Multicall3 unavailable");
  const snapshot = {
    blockNumber,
    multicallAddress: mc.address,
    allowFailure: false,
    batchSize: 0,
  } as const;
  const records = await client.multicall({
    ...snapshot,
    contracts: ["ArtifactNFT", "DFXStarConfig"].map(
      (name) =>
        ({
          address: world,
          abi,
          functionName: "getRecord",
          args: [resourceToHex({ type: "table", namespace: "df", name }), []],
        }) as const,
    ),
  });
  const nft = getAddress(records[0][0]),
    token = getAddress(sliceHex(records[1][0], 20, 40));
  const [market, origin] = await client.multicall({
    ...snapshot,
    contracts: [
      { address: nft, abi, functionName: "market" },
      { address: nft, abi, functionName: "seasonWorld" },
    ],
  });
  if (!market || market === zeroAddress || origin !== getAddress(world))
    throw Error("Wrong season");
  if (inventory && owner === zeroAddress) throw Error("Missing wallet");
  const [collection, payment, total, ended, burnBps] = await client.multicall({
    ...snapshot,
    contracts: [
      { address: market, abi, functionName: "collection" },
      { address: market, abi, functionName: "paymentToken" },
      inventory
        ? ({
            address: nft,
            abi,
            functionName: "balanceOf",
            args: [owner],
          } as const)
        : ({ address: market, abi, functionName: "listingCount" } as const),
      { address: world, abi, functionName: "df__gameEnded" },
      { address: market, abi, functionName: "burnBps" },
    ],
  });
  if (
    collection !== nft ||
    payment !== token ||
    token === zeroAddress ||
    total == null ||
    typeof ended !== "boolean" ||
    !Number.isInteger(burnBps) ||
    burnBps < 0 ||
    burnBps > 10000
  )
    throw Error("Invalid market");
  const count = Number(total);
  const offset = page * pageSize;
  const indices = Array.from(
    { length: Math.min(pageSize, Math.max(0, count - offset)) },
    (_, i) => BigInt(offset + i),
  );
  const rows: Offer[] = [];
  if (indices.length) {
    const ids = await client.multicall({
      ...snapshot,
      contracts: indices.map((i) =>
        inventory
          ? ({
              address: nft,
              abi,
              functionName: "tokenOfOwnerByIndex",
              args: [owner, i],
            } as const)
          : ({
              address: market,
              abi,
              functionName: "listingAt",
              args: [i],
            } as const),
      ),
    });
    if (new Set(ids).size !== indices.length || ids.length !== indices.length)
      throw Error("Incomplete page");
    const items = await client.multicall({
      ...snapshot,
      contracts: ids.flatMap((id) => [
        { address: nft, abi, functionName: "getArtifact", args: [id] } as const,
        {
          address: nft,
          abi,
          functionName: "depositAvailableAt",
          args: [id],
        } as const,
        { address: market, abi, functionName: "listings", args: [id] } as const,
      ]),
    });
    ids.forEach((id, i) => {
      const [index, rarity] = items[i * 3] as readonly [number, number, number];
      const available = items[i * 3 + 1] as bigint;
      const [seller, price, nonce] = items[i * 3 + 2] as readonly [
        Address,
        bigint,
        bigint,
      ];
      if (
        !id ||
        ![1, 4, 5, 6].includes(index) ||
        !(rarity >= 1 && rarity <= 5) ||
        !available ||
        !seller ||
        price == null ||
        nonce == null ||
        (inventory
          ? seller !== zeroAddress
          : seller === zeroAddress || !price || !nonce)
      )
        throw Error("Inconsistent listing");
      rows.push({
        id,
        index,
        rarity,
        available,
        ...(inventory ? {} : { seller, price, nonce }),
      });
    });
  }
  return { market, nft, token, count, timestamp, ended, burnBps, rows };
}
