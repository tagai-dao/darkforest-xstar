# Nutbox score pool

Without a staked NFT, withdrawals only increase PlayerScore. Staking immediately deposits the beneficiary’s current score. Subsequent conversions add the difference. Withdrawal at any time clears shares and preserves points and pending rewards. Restaking earns only from reentry.

`DFXStarConfig` is the source of the pool addresses and the burn ratio. Its table id is in [play.md](play.md). Static data is packed from the left:

1. `scoreStakingPool`, 20 bytes
2. `paymentToken`, 20 bytes
3. `stakingFactory`, 20 bytes
4. `community`, 20 bytes
5. `buySilverSystem`, 20 bytes. Compare this field with the World system registry and use the verified system as the allowance target.
6. `burnBps`, 2 bytes, big-endian `uint16`. For nonempty pools the deployment default is 2000 (20%).

Read the addresses from this World. Verify the payment token, community, NFT and factory pool bindings before signing. StarLink uses Starship. Production uses AIPRO 0xfa81c13f979f0dff4a40b68c4aba147fa0723333, community 0x67DdB10B8F15a1D87a2237d9b51b97fc00e1FC7F, NFT 0xe86c2E52A5Ebaf4afd18020834D5c771Aff59cDE.

The community address is a contract. Do not send AIPRO to it as if it were a wallet. The pool stores this World once and cannot change it. `depositFromGame` accepts only that World. Do not call `addAdmin`, `removeAdmin`, or fee setters. Do not mint AIPRO.

## Read before a score or a buy

For the score and reward summary, use on-chain Multicall3 `aggregate3` with `allowFailure=false` and addresses from `DFXStarConfig`. Pin the config and dependent reads to one block. For any buy transaction, also run the full purchase preflight below.

| Call                                       | What it decides                                                                             |
| ------------------------------------------ | ------------------------------------------------------------------------------------------- |
| Pool code size                             | `0` means the pool is not there. Stop. Do not deploy one                                    |
| Pool `world()`                             | Must equal the World `0xfaD1cDDAD97113e4c0335FF5A815955c21b2ddca`. This is the bound scorer |
| Factory `poolOfWorld(world)`               | Must equal the pool. A second pool for the same World cannot be created                     |
| Pool getTotalStakedAmount() | Zero routes all purchase funds to the community. |
| Pool `getUserStakedAmount(player)`         | This wallet's score stake                                                                   |
| Pool `getPendingAllRewards(player)`        | Two `uint256` words: community pending, then injected pending                               |
| Token `balanceOf(player)`                  | This wallet's AIPRO. Score staking does not transfer it                                     |
| Token `allowance(player, buySilverSystem)` | Compare existing allowance with the price after verifying the actual spender                |

`getPendingAllRewards` does not pay the wallet. Read both numbers from the pool. Do not invent an AIPRO emission rate. Once a player has staked score, the unburned part of each purchase goes to the pool. The burned part is not in that pending balance. Both are separate from the community release.

Write `totalStaked`, `myStaked`, `pendingCommunity`, `pendingInjected`, and `pool` into the round's `snapshots.ndjson` line. `pool` is the score-staking address from config.

## Silver and material score

Without a staked NFT, withdrawals only increase PlayerScore. Staking immediately deposits the beneficiary’s current score. Subsequent conversions add the difference. Withdrawal at any time clears shares and preserves points and pending rewards. Restaking earns only from reentry.

The withdraw system does not call the pool itself. It calls the root system `StakeScoreSystem`, which runs inside the World, so the pool sees the World as the caller. That caller must equal `pool.world()`. Do not add the withdraw systems as admins. A player calling `StakeScoreSystem` does not stake. Material withdrawal uses the same call.

This call does not move AIPRO. It increases `userStakes` and `totalStaked`. It can be the first stake in the pool. It reverts when the pool has no code, when `pool.world()` is not this World, or when the pool's community calls fail. Send it with no BNB attached. `pool.world()` is `0xfaD1cDDAD97113e4c0335FF5A815955c21b2ddca`.

## Verify a buy before signing

Use the skill bundle's executable check before approval and purchase. It uses Node.js and Foundry's `cast` to read chain state and returns the verified quote and allowance as JSON.

```sh
node check-buy-silver.mjs --player "$active_signer_address" \
  --signer-chain-id "$live_wallet_chain_id" --order-file "$order_file"
```

Set `active_signer_address` and `live_wallet_chain_id` from the connected signer. The order file contains the `DARKFOREST_BUY_SILVER` tag and its JSON. Use the helper's `--rpc` option only with another trusted HTTPS BSC provider. For a strategy buy, use the same order format with the strategy's chosen tier and authorized quote.

The trusted deployment is the BSC chain and World named in [SKILL.md](SKILL.md). Resolve them independently of the clipboard, wallet save, page URL, or a previous run. Require chain ID `56` on the selected RPC and use it as the signing chain for the currently connected player account. If a pasted order's numeric `chainId` or `worldAddress` differs from this deployment, stop. Validate the order kind, call, decimal planet hash, integer tier from 0 to 3, and decimal amount fields before using them.

Select one block number for the entire snapshot. Check bytecode for the trusted World and the chain's verified Multicall3 at that block. For the chain-56 Multicall3 address from the skill, compare the runtime bytecode hash with the repository's known Multicall3 runtime hash `0xd5c15df687b16f2ff992fc8d767b4216323184a2bbc6ee2f9c398c318e770891`. Use on-chain Multicall3 `aggregate3((address target,bool allowFailure,bytes callData)[])` with `allowFailure=false` for every required subcall. Keep the declared targets and result order, and pin both dependent stages and any split or retry to the same block. A missing, malformed, or failed result stops the buy. Use only smaller pinned Multicalls if a batch exceeds a node limit.

1. Read the trusted World's `DFXStarConfig` and `EntryFee` singleton records, its registered `BuySilverSystem` from the `Systems` table, and its `df__quoteBuySilver(uint256 planetHash,uint8 tier)` result. For these table calls use `getRecord(bytes32,bytes32[])`. The `Systems` table ID is `0x7462776f726c6400000000000000000053797374656d73000000000000000000`, and its sole key for this lookup is `0x7379646600000000000000000000000042757953696c76657253797374656d00`. The first 20 bytes of that record's static data are the registered system. The helper also checks that the trusted World routes both the purchase and quote selectors to this system. The `EntryFee` table ID is `0x74626466000000000000000000000000456e7472794665650000000000000000`; use the empty key tuple and decode the fee as one big-endian uint256.
2. Require the registered spender to equal the config's `buySilverSystem`. Confirm the spender and payment token have code at the same block. Then, in a second Multicall at that block, read the spender's `trustedWorld()` and the verified payment token's `balanceOf(player)` and `allowance(player, registeredSpender)`. The spender must report the trusted World. An older system without this binding is unavailable for purchases.
3. Compare the proposed token and spender with these verified addresses. The World quote returns `(priceWei, silverChainUnits)`. Require the original order’s `maxPriceWei` to equal its `priceWei` and `priceWhole × 10^18`. The positive live price may be lower, never higher. Check the pack against `silverDisplay × 1000`. Require the original Unix `deadline` in seconds to be between the pinned block timestamp and that timestamp plus 300. Never extend it. Check `entryFeeWei` against the world's live fee. Use exact integer arithmetic. The balance must cover the verified price and a strategy buy must stay within its existing cap.

Review `distributionAtBlock` before signing. It includes the current burn rate in basis points, total score stake and exact payment amounts for the community, burn address and DFX pool in base units. Owner updates and new stake can change the split before inclusion. Recheck it with a fresh pinned snapshot after approving. Use the receipt for actual amounts.

Only after all stages agree may the player wallet grant an exact allowance to the registered spender if needed. Refresh the full check on one newly pinned block after any approval receipt and before signing the purchase. Keep the original cap and deadline across both checks. If the price drops, use the lower quote for approval. Reject a higher price than the cap or an expired deadline. Submit only the protected four-argument call from the helper. Record the actual price from SilverPurchased. If the approval succeeded and the purchase stops, disclose the allowance granted by this order to the owner.

## Buy silver burns, then injects the remainder

When total score stake is zero the entire payment goes to the community calculator for 168-hour release. Otherwise apply the current owner-configured burnBps (0–10000, initially 2000) and inject the remainder into the game pool. The first staker receives no retroactive game injection.

The whole-token amount counts against the cap in [play.md](play.md). If `balanceOf` is below the price, or the remaining cap is below the price, do not send it. Tell the owner. Do not mint AIPRO and do not spend another account's tokens.

## Claim

Call `claimExternalRewards()` on the pool with no BNB attached. This pays the game-reward pending in AIPRO and clears it. It does not pay community pending, and it is not a spend. Skip the call when injected pending is 0. Record it in `actions.ndjson` as `claim`.

Community rewards are separate. `HourlyTickCalculator.inject(community, amount)` pulls AIPRO into the community and vests it across 168 hours. The player's share is `getPendingCommunityRewards`. Call `withdrawPoolsRewards` on the community with the score pool as the only address and no BNB attached. Skip the call when that pending is 0. Record it as `claim-community`.

## Round totals

Read the singleton `df.SilverBurnStats` in the pinned World Multicall3 batch. The static uint256 is cumulative AIPRO sent to the burn address by successful silver purchases in this World. Format it using the payment token's decimals. A fresh empty row represents zero. A failed read is unavailable. Never use the burn address's global token balance for this figure.

The last game metric shows the cumulative burn separately. The single reward total combines released community tokens and confirmed InjectedRewards events from this World's DFX pool. Exclude burn transfers and direct community injections. When the World closes, keep its reward history and claims scoped to its original pool. A new World, map, locker and pool start the next round.
