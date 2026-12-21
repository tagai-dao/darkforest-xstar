import type { Offer } from "@backend/GameLogic/artifactMarket";
import { getAddress, zeroAddress, type Address } from "viem";

export function marketAction(row: Offer, owner: Address) {
  return !row.seller
    ? "list"
    : row.seller.toLowerCase() === owner.toLowerCase()
      ? "cancel"
      : "buy";
}

// Copy intent only. The Agent reconstructs calldata from a verified chain snapshot.
export function marketOrder(
  chainId: number,
  world: string,
  player: Address,
  market: { market: Address; nft: Address; token: Address },
  row: Offer,
  price: bigint,
) {
  const action = marketAction(row, player);
  if (
    !chainId ||
    player === zeroAddress ||
    price <= 0n ||
    price % 100n ||
    row.id <= 0n ||
    (action !== "list" && (!row.nonce || row.price !== price))
  )
    throw Error("Invalid market order");
  return (
    "DARKFOREST_ARTIFACT_MARKET\n" +
    JSON.stringify({
      kind: "darkforest-artifact-market",
      version: 1,
      action,
      chainId,
      world: getAddress(world),
      player,
      market: market.market,
      nft: market.nft,
      paymentToken: market.token,
      artifactId: String(row.id),
      seller: row.seller ?? player,
      priceWei: String(price),
      nonce: String(row.nonce ?? 0n),
    })
  );
}
