import { type Address, parseAbi, type PublicClient, zeroAddress } from "viem";

const LOCKER_ABI = parseAbi(["function nft() view returns (address)"]);
const NFT_ABI = parseAbi([
  "function tokenURI(uint256 tokenId) view returns (string)",
]);

function assetUrl(
  value: string,
  kind: "metadata" | "image",
  base?: string,
): string {
  const uri = value.trim();
  if (kind === "metadata" && /^data:application\/json(?:;[^,]+)?,/i.test(uri))
    return uri;
  if (kind === "image" && /^data:image\/[a-z0-9.+-]+(?:;[^,]+)?,/i.test(uri))
    return uri;
  if (uri.startsWith("ipfs://")) {
    const path = uri.slice("ipfs://".length).replace(/^ipfs\//, "");
    if (path) return `https://gateway.pinata.cloud/ipfs/${path}`;
  }
  const url = new URL(uri, base);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Unsupported NFT asset URL");
  }
  return url.href;
}

export async function readStakedNftImage(
  client: PublicClient,
  locker: Address,
  tokenId: bigint,
  blockNumber: bigint,
  signal: AbortSignal,
): Promise<string> {
  const multicall = client.chain?.contracts?.multicall3;
  if (!multicall || BigInt(multicall.blockCreated ?? 0) > blockNumber)
    throw new Error("Multicall3 unavailable for the NFT snapshot");

  // The token ID and both contract reads describe the same wallet snapshot.
  const options = {
    multicallAddress: multicall.address,
    blockNumber,
    allowFailure: false,
  } as const;
  const [collection] = await client.multicall({
    ...options,
    contracts: [{ address: locker, abi: LOCKER_ABI, functionName: "nft" }],
  });
  if (!collection || collection.toLowerCase() === zeroAddress) {
    throw new Error("Game Pass collection is unavailable");
  }
  signal.throwIfAborted();
  const [tokenUri] = await client.multicall({
    ...options,
    contracts: [
      {
        address: collection,
        abi: NFT_ABI,
        functionName: "tokenURI",
        args: [tokenId],
      },
    ],
  });
  return resolveNftImage(tokenUri, signal);
}

export async function resolveNftImage(tokenUri: string, signal: AbortSignal) {
  if (!tokenUri?.trim()) throw new Error("Game Pass metadata URI is empty");

  const metadataUrl = assetUrl(tokenUri, "metadata");
  const response = await fetch(metadataUrl, {
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok) throw new Error("Game Pass metadata is unavailable");
  if (response.headers.get("content-type")?.startsWith("image/"))
    return metadataUrl;

  const metadata: unknown = await response.json();
  if (
    !metadata ||
    typeof metadata !== "object" ||
    !("image" in metadata) ||
    typeof metadata.image !== "string" ||
    !metadata.image.trim()
  ) {
    throw new Error("Game Pass metadata has no image");
  }
  return assetUrl(metadata.image, "image", response.url || metadataUrl);
}
