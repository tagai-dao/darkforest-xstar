# Actions

Each action below has three parts. **Send** is the call and the arguments. **Effect** is what the receipt changes. **Impact** is what that change does to later moves, other wallets, score, stake, or AIPRO. The strategy file chooses the sequence of actions for the round. Send that sequence in order, as [play.md](play.md) describes. Map mining is not an action here. It stays in [mining.md](mining.md).

Population and silver amounts on chain are display amounts times 1000. Hashes in calls are decimal integers, the planet hash with no `0x` prefix. Gameplay calls go to the paired browser, which signs with the proxy. Asset calls, registration, spawn, guild management, junk-limit purchases, silver purchases and reward claims stay on the main wallet. Wait for a successful receipt. Only then append one line to `actions.ndjson` and, if AIPRO moved, one line to `spends.ndjson`. Derive `time` from the receipt block's chain timestamp in UTC; do not use local submission time or the key `at`. Never create an executed-action record for a failed, pending, or unreceipted transaction.

A World call that charges the entry fee needs `value` of at least `1000000000000` wei. `df__buyJunk` does not charge that fee. Its `value` is only the junk-limit price below.

The `strategy` field is the current filename, such as `aggressive.md`. An order the owner pasted is not a strategy decision, so its line has no `strategy` key.

## Recording a pasted order

A pasted order is the owner's own call. Write its line after the receipt with `time`, `action`, `detail`, and `tx`, and `to` on a move. `detail` carries every parameter the block carried, so the owner can read what was sent without opening the block. Write amounts in display units: a chain amount in the block divided by 1000, and `pendingWei` or a price in wei divided by 10^18 as AIPRO. `valueWei` on a junk purchase divided by 10^18 is BNB. Do not write `circuit`, a proof, or `entryFeeWei`.

Write a planet as `(x, y)` so the page can jump to it. A block that carries coordinates in `circuit` gives them as field elements. Read [Proof system](SKILL.md#proof-system) first. A value above half of the selected field modulus is a negative coordinate. Subtract that modulus. Use the BLS proof bytes and BLS call names for all BLS actions below. When the block has no coordinates, use them from a planet file this turn already read, such as `owned.json` or `homeLocations.json`. If none has that planet, write its `planetHashHex`.

| Order                          | `action`                                                                    | `detail`                                                                                                                                                                                   |
| ------------------------------ | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DARKFOREST_MOVE`              | `move`                                                                      | `<population> energy, <silver> silver from (x1, y1) to (x2, y2)`. Add `, artifact #<artifactId>` when it is not `0`. Add `, material <resourceId> x <amount>` for each material. Set `to`. |
| `DARKFOREST_REVERT_MOVE`       | `revert-move`                                                               | `move <moveId> heading to <planet>`. Set `to` to the source hash.                                                                                                                          |
| `DARKFOREST_WITHDRAW_MATERIAL` | `withdraw-material`                                                         | `<amount> of material <materialType> from <planet>`                                                                                                                                        |
| `DARKFOREST_WITHDRAW_SILVER`   | `withdraw-silver`                                                           | `<amount> silver from <planet>`                                                                                                                                                            |
| `DARKFOREST_BUY_SILVER`        | `buy-silver`                                                                | `tier <tier>, <silverDisplay> silver for <priceWhole> AIPRO on <planet>`                                                                                                                   |
| `DARKFOREST_UPGRADE`           | `upgrade`                                                                   | `range +<rangeTimes>, speed +<speedTimes>, defense +<defenseTimes> on <planet>`                                                                                                            |
| `DARKFOREST_ADD_JUNK`          | `add-junk`                                                                  | `<planet>, biomebase <biomebase>, junk <used> of <limit>`                                                                                                                                  |
| `DARKFOREST_CLEAR_JUNK`        | `clear-junk`                                                                | `<planet>, abandoned` when `ownsPlanet` is true, otherwise `<planet>, quota returned`                                                                                                      |
| `DARKFOREST_BUY_JUNK`          | `buy-junk`                                                                  | `limit <currentAllocation * 1000> to <limit>, paid <valueWei as BNB> BNB`                                                                                                                  |
| `DARKFOREST_FIND_ARTIFACT`     | `prospect` when `phase` is `prospect-then-find`, then `find-artifact`       | Prospect uses `<planet>, biomebase <biomebase>`. Find uses `<planet>, artifact #<id> · <rarity> <type>, biomebase <biomebase>`. Read the artifact details from the find receipt below.     |
| `DARKFOREST_USE_ARTIFACT`      | `charge-artifact`, `activate-artifact`, `shutdown-artifact`, or `land-bomb` | `artifact #<artifactId> on <planet>, <dataKind>`. For `wormhole` add `, to <targetPlanet>`. For `reveal` add `, reveals <targetPlanet>`. For `land-bomb` the planet is the hit target.     |
| `DARKFOREST_CLAIM_REWARDS`     | `claim`                                                                     | `<pendingWei as AIPRO> AIPRO game reward from pool <pool>`                                                                                                                                 |
| `DARKFOREST_CLAIM_COMMUNITY`   | `claim-community`                                                           | `<pendingWei as AIPRO> AIPRO community reward from pool <pool>`                                                                                                                            |

Example of a pasted move:

```json
{
  "time": "2026-11-19T09:30:00Z",
  "action": "move",
  "detail": "12500 energy, 300 silver from (80233, 400) to (79954, -137)",
  "tx": "0x",
  "to": "<64 hex>"
}
```

A message with several orders writes one line per receipt, in the order the calls were sent. A buy also appends its `spends.ndjson` line as before.

## Catalog

These are the player calls. `legacyMove`, `legacyUpgradePlanet`, `legacyRevealLocation`, `findArtifact`, and `initializePlayer` run the same body as the current function. Send the current name. A call marked "ask" locks the AIPRO NFT or spends AIPRO or BNB beyond the entry fee, so ask the owner before the first one.

| Action                              | Call                                                                 | Ask            |
| ----------------------------------- | -------------------------------------------------------------------- | -------------- |
| Mint an AIPRO NFT                   | NFT `mint(uint256)` payable in [SKILL.md](SKILL.md)                  | yes            |
| Stake an AIPRO NFT                  | NFT `approve`, locker `stake` in [SKILL.md](SKILL.md)                | yes            |
| Register, spawn                     | `df__registerPlayer`, `df__spawnPlayer` in [home.md](home.md)        | no             |
| Rename                              | `df__changePlayerName`                                               | no             |
| Authorize separate burner | `df__authorizeBurnerFor` | no |
| Change burner                       | `df__changeBurnerWallet`                                             | no             |
| Move                                | `df__move`                                                           | no             |
| Recall a fleet                      | `df__revertMove`                                                     | no             |
| Reveal coordinates                  | `df__revealLocation`                                                 | no             |
| Upgrade                             | `df__upgradePlanet`                                                  | no             |
| Register junk, clear junk           | `df__addJunk`, `df__clearJunk`                                       | no             |
| Raise the junk limit                | `df__buyJunk`                                                        | yes            |
| Buy silver                          | `df__buySilver`                                                      | yes, AIPRO cap |
| Withdraw silver                     | `df__withdrawSilver`                                                 | no             |
| Withdraw material                   | `df__withdrawMaterial`                                               | no             |
| Claim injected AIPRO                | pool `claimExternalRewards`                                          | no             |
| Prospect, find an artifact          | `df__prospectPlanet`, `df__findingArtifact`                          | no             |
| Charge, activate, shut down         | `df__chargeArtifact`, `df__activateArtifact`, `df__shutdownArtifact` | no             |
| Land a pink bomb                    | `destroy` on the pink-bomb proxy                                     | no             |
| Withdraw or deposit an artifact NFT | `df__withdrawArtifact`, `df__depositArtifact`                        | no             |
| Guild                               | the twelve `df__` guild calls below                                  | create asks    |
| Set an emoji                        | `df__setPlanetEmoji`                                                 | no             |
| GPT credits                         | `df__buyGPTTokens`, `df__spendGPTTokens`, `df__sendGPTTokens`        | buy asks       |
| Advance the clock                   | `df__tick`                                                           | no             |

Do not call these. They are closed or limited to the namespace owner: `InitializeSystem`, `PlanetWriteSystem`, `TestOnlySystem`, `df__pause`, `df__unpause`, `df__updateTickRate`, `df__updateEntryFee`, `df__disableArtifactWithdrawal`, `df__registerArtifact`, and `GuildSystem.withdraw`. `df__registerArtifact` accepts only the artifact install module.

## Move

**Send.** Capture, reinforce, and attack are one World call. Prove with `packages/client/src/Shared/snarks/move.wasm` and `move.zkey`, from `packages/client`, using the browser bundle `packages/client/public/snarkjs.min.js`. Circuit inputs are strings: `x1`, `y1`, `x2`, `y2`, `r` (world radius `100000`), `distMax` (ceil of the distance), `PLANETHASH_KEY` `roundMap.planetHashKey`, `SPACETYPE_KEY` `roundMap.spaceTypeKey`, `SCALE` `roundMap.perlinLengthScale`, `xMirror` `0`, `yMirror` `0`, `targetDistFromOriginSquare` (`x2^2 + y2^2`).

World `df__move` takes the Groth16 proof, the 11 public signals in this order, then population, silver, artifact id, and a materials array: from hash, to hash, perlin at the destination, world radius, distMax, `roundMap.planetHashKey`, `roundMap.spaceTypeKey`, `roundMap.perlinLengthScale`, `0`, `0`, destination radius square. It reverts with `PlanetOwnershipMismatch` when the source owner and junk owner differ. The destination's junk owner is not checked.

**Pasted order.** The page copies a `DARKFOREST_MOVE` block when the owner drags from one planet to another. That block is the move to send. Follow [SKILL.md](SKILL.md) under Pasted fleet and send it to the paired browser in the same turn it is read. Do not prove or sign it locally. `population` is the departure energy. Do not ask for another amount. Do not choose another planet. When `artifactId` is not `0`, the owner selected that artifact and dragged it with the fleet. Do not clear it. Record `to` as `toHashHex`.

**Effect.** The source energy, silver, and materials fall by the amounts sent. Silver and materials arrive in full. Energy arrives after the distance loss in [rules.md](rules.md). The fleet stays in flight until the arrival tick. A paused ticker does not advance that tick, so the fleet does not arrive. On arrival, a capture of an unowned planet leaves the arrived energy there and sets the owner to this wallet. A reinforce adds that energy to a planet this wallet or the same guild already owns, and adds the silver and materials up to the destination cap. An attack reduces the destination, and a successful attack sets the owner to this wallet. Silver and materials do not increase the damage.

**Impact.** Energy gathered on a planet this wallet holds can leave again from that planet. The next voyage uses that planet's range and speed, so an attack from a farther-ranged or faster planet can arrive sooner, or with energy, when a direct send from the producing planet would not. That second send waits until this fleet has arrived, and the departure planet must already be registered by this wallet. The destination junk owner does not move with a capture, so a newly captured planet cannot launch until this wallet registers it. The previous junk owner keeps that quota until then. Other players can see the fleet when they know the destination. Record `move` with `to` set to the destination hash, 64 lowercase hex characters and no `0x` prefix. The next round reads that fleet from `to`. Other actions omit `to`.

## Upgrade

**Send.** World `df__upgradePlanet(uint256 planetHash, uint256 rangeTimes, uint256 speedTimes, uint256 defenseTimes)`. The three integers are extra levels to apply, not the new totals. No proof. It reverts when this wallet is not both the owner and the junk owner, or when the planet does not have enough silver.

**Effect.** Silver on that planet falls by the upgrade cost. Range, speed, or defense increases immediately.

**Impact.** A higher range changes which planets the next move can reach. The silver spent is no longer available for another upgrade or for a later withdraw. Record `upgrade`.

**Pasted order.** The page copies a `DARKFOREST_UPGRADE` block when the owner clicks an upgrade. That block is the upgrade to send. Follow [SKILL.md](SKILL.md) under Pasted upgrade and send it to the paired browser in the same turn it is read. Call `df__upgradePlanet` with `planetHash`, `rangeTimes`, `speedTimes`, and `defenseTimes`. Attach `entryFeeWei`. Do not ask which stat.

## Buy silver

**Send.** For a strategy buy, set maxPriceWei to the approved quoted wei and deadline to the pinned block timestamp plus 300 seconds. Check the maximum against the remaining spending cap. Never change those fields after approval. Create a candidate order in the same format as a pasted order using the selected tier and the planned price within the owner's existing cap. Before either transaction, run the purchase preflight in [nutbox.md](nutbox.md#verify-a-buy-before-signing). It verifies the chain and World, reads the configured token and actual registered spender, checks the spender's World binding, and fetches the on-chain quote and entry fee. The allowance target is the verified spender. If approval is needed, approve the exact verified price and refresh the full preflight after its receipt before calling World `df__buySilver(uint256 planetHash, uint8 tier, uint256 maxPriceWei, uint256 deadline)`. Skip level 0, spacetime rips, packs that exceed silver capacity, and strategy buys beyond the token balance or remaining AIPRO cap.

**Effect.** The planet gains the purchased silver. When total score stake is zero the entire payment goes to the community calculator for 168-hour release. Otherwise apply the current owner-configured burnBps (0–10000, initially 2000) and inject the remainder into the game pool. The first staker receives no retroactive game injection.

**Impact.** Stakers can later claim their share of the injected remainder. The burned part is not claimable. A wallet that owns all of the stake mostly receives that remainder back on claim. The planet's level does not change, so a later pack on the same planet uses the same row unless the frontier has risen. Registering while the stored tick is 0 leaves `addJunkTick` at 0, so buy silver on that planet keeps reverting until a later registration sees a non-zero tick. Record the discounted whole-token amount in `spends.ndjson` and record `buy-silver`.

**Pasted order.** The page copies a `DARKFOREST_BUY_SILVER` block when the owner chooses a tier. Follow [SKILL.md](SKILL.md#pasted-silver-purchase) and verify the complete order before authorizing payment. A mismatch or unavailable read stops the purchase. After a successful purchase receipt, record the verified whole-token price as the spend.

## Withdraw silver

**Send.** World `df__withdrawSilver(uint256 planetHash, uint256 amount)`. The amount is chain units, display times 1000, and must be at least 10% of the silver cap. The planet must be an owned spacetime rip with this wallet as junk owner.

**Effect.** Silver falls by the amount withdrawn. Without a staked NFT, withdrawals only increase PlayerScore. Staking immediately deposits the beneficiary’s current score. Subsequent conversions add the difference. Withdrawal at any time clears shares and preserves points and pending rewards. Restaking earns only from reentry.

**Impact.** Record withdraw-silver and update the guild silver total when applicable.

**Pasted order.** The page copies a `DARKFOREST_WITHDRAW_SILVER` block when the owner copies a spacetime-rip silver conversion. That block is the withdrawal to send. Follow [SKILL.md](SKILL.md) under Pasted silver score and send it to the paired browser in the same turn it is read. Use its `planetHash` and `amount` as the call arguments, and its `entryFeeWei` as the transaction value. `amount` is already chain units. Do not ask for another amount. Do not choose another planet. A silver mine cannot take this call.

## Add junk

**Send.** World `df__addJunk(uint256 planetHash, uint256 biomebase, Proof proof)`. The caller must own the planet after the call settles, as [rules.md](rules.md) describes. The call ticks, applies a due inbound fleet, then checks the owner. A table read that still shows the zero address is the last write, not that check. Compute the settlement off chain and send this call to the paired browser when it leaves this wallet as the owner. Prove with `packages/client/src/Shared/snarks/biomebase.wasm` and `biomebase.zkey`, from `packages/client`, using `packages/client/public/snarkjs.min.js`. Circuit inputs are strings: `x`, `y`, `PLANETHASH_KEY` `roundMap.planetHashKey`, `BIOMEBASE_KEY` `roundMap.biomeBaseKey`, `SCALE` `roundMap.perlinLengthScale`, `xMirror` `0`, `yMirror` `0`. `biomebase` is the perlin value at that coordinate with key `roundMap.biomeBaseKey`. The proof's public signals are the planet hash, that biomebase, `roundMap.planetHashKey`, `roundMap.biomeBaseKey`, `roundMap.perlinLengthScale`, `0`, `0`. Pass that same biomebase as the second argument. A value of 0 is valid only when the perlin value is 0.

**Effect.** The level cost is `50, 55, 60, 65, 75, 100, 200, 250, 300, 500` for levels 0 through 9. The call reverts when used junk plus that cost is above the limit. On success this wallet's used junk rises by the cost, this wallet becomes the junk owner, and `addJunkTick` becomes the current tick. A previous junk owner's used junk falls by the same cost. The first registration of an asteroid field initializes its materials. No AIPRO moves.

**Impact.** Move, upgrade, withdraw, buy silver, and artifact calls on this planet stay closed until the owner and the junk owner match. Energy and silver grow on later ticks only after they match, and they do not grow while the ticker is paused. Registering at stored tick 0 writes `addJunkTick` 0, which still blocks buy silver. Record `add-junk` with the planet and the used and limit numbers.

**Pasted order.** The page copies a `DARKFOREST_ADD_JUNK` block when the owner copies a registration. Follow [SKILL.md](SKILL.md) under Pasted junk registration and send it to the paired browser in the same turn it is read. Use its `circuit` as the prover input, its `biomebase` as the second argument, and its `entryFeeWei` as the transaction value. Do not ask which planet.

## Clear junk

**Send.** World `df__clearJunk(uint256 planetHash)`. No proof. The caller must be the junk owner. The planet owner does not have to be this wallet.

**Effect.** Used junk falls by that planet's level cost and the junk owner becomes the zero address. When this wallet also owns the planet, the owner becomes the zero address too. Energy and silver stay on the planet.

**Impact.** Clearing a planet this wallet still owns abandons it and permanently resets its upgrades without a silver refund. Move artifacts away first. Anyone can capture what is left. Clearing a planet someone else owns only returns the quota; they keep the planet and still cannot launch until they register. Record `clear-junk` and say whether the planet was abandoned.

**Pasted order.** The page copies a `DARKFOREST_CLEAR_JUNK` block when the owner copies a clear. Follow [SKILL.md](SKILL.md) under Pasted junk clear and send it to the paired browser in the same turn it is read. Call `df__clearJunk` with `planetHash` and attach `entryFeeWei`. There is no proof. When `ownsPlanet` is true, the planet was abandoned.

## Buy a higher junk limit

**Send.** World `df__buyJunk(uint256 allocation)` with `value` equal to the fee below. This call does not charge the entry fee. Ask the owner before the first purchase. Do not write `spends.ndjson`. `allocation` is the new cap counted in thousands. The stored limit becomes `allocation * 1000`. After spawn the allocation is 1, so the limit is 1000. The argument must be at least the current allocation and at most 1000. The cumulative fee, in BNB, is 0 at allocation 1, `(allocation - 1) * 0.003` from 2 through 8, and `0.021 + (allocation - 8)^2 * 0.003` from 9 upward. Send the difference between the new fee and the current fee, as wei: that BNB amount times 10^18.

**Effect.** Only the limit changes. Used junk stays the same. No AIPRO moves.

**Impact.** A higher limit is what lets the next `add-junk` succeed after `JunkLimitExceeded`. The BNB does not return. Record `buy-junk` with the new limit and the BNB paid.

**Pasted order.** The page copies a `DARKFOREST_BUY_JUNK` block from the 购买 button beside 垃圾额度. Follow [SKILL.md](SKILL.md) under Pasted junk purchase and send it in the same turn it is read. Call `df__buyJunk(allocation)` and attach `valueWei`. A pasted purchase is the owner's own choice, so do not ask first.

## Claim injected rewards

**Send.** On the pool from [nutbox.md](nutbox.md), call `claimExternalRewards()` with value 0. Skip it when injected pending is 0.

**Effect.** The pending injected balance is paid in the community token and then cleared. Community-emission pending stays unclaimed.

**Impact.** This is income, not a spend. It does not change stake or score. Record `claim`.

**Pasted order.** The page copies a `DARKFOREST_CLAIM_REWARDS` block from the 游戏奖励 line. Follow [SKILL.md](SKILL.md) under Pasted game reward claim and send it in the same turn it is read. Use the game and wallet specified by the copied order. Call `claimExternalRewards()` on `pool` with exactly `valueWei` wei. Skip it when `pendingWei` is `0`.

## Claim community rewards

**Send.** On the community from [nutbox.md](nutbox.md), call `withdrawPoolsRewards` with the score pool as the only address and value 0. Skip it when community pending is 0.

**Effect.** The pending community balance is paid in AIPRO and then cleared. Game-reward pending stays unclaimed. Stake and score stay as they are.

**Impact.** This is income, not a spend. The release is the part of the community injection that has vested, split by stake. Record `claim-community`.

**Pasted order.** The page copies a `DARKFOREST_CLAIM_COMMUNITY` block from the 社区奖励 line. Follow [SKILL.md](SKILL.md) under Pasted community reward claim and send it in the same turn it is read. Use the game and wallet specified by the copied order. Call `withdrawPoolsRewards` on `community` with `[pool]` and attach exactly `valueWei` wei. Skip it when `pendingWei` is `0`.

## Rename and burner

**Send.** `df__changePlayerName(string newName)` requires a registered player and a name hash nobody owns. `df__changeBurnerWallet(address newBurner)` requires a burner that is not already mapped. Neither spends a token.

**Effect.** The old name stays reserved. Rotating the burner removes the previous reverse mapping. A separate signing address must first send `df__authorizeBurnerFor(player)` itself. Consent expires after one hour and is consumed at registration or rotation. The burner can revoke pending consent with the zero address. The player can use their own address without consent.

**Impact.** Only the player controls rotation. Check that the old key no longer works. Browser proxy binding uses this same burner slot, as [browser-wallet.md](browser-wallet.md) describes. Record `rename` or `change-burner` as appropriate.

## Recall a fleet

**Send.** Call World `df__revertMove(uint64 moveId, bytes32 toPlanetHash)` with the current destination. The captain must still own the source. Check the running clock and require `2 * (settleTick - departureTick) < arrivalTick - departureTick`. Allow time for confirmation. A paused World rejects recalls.

**Effect.** The fleet leaves the destination queue. It returns to the source after the elapsed outbound time with its artifact and half the population, silver and materials, rounded down. The same move cannot be recalled twice.

**Impact.** The other half of the energy and silver is gone. The destination no longer has this inbound fleet. Record `revert-move` and set `to` to the source hash the fleet is now returning to.

**Pasted order.** The page copies a `DARKFOREST_REVERT_MOVE` block from an in-flight fleet. Follow [SKILL.md](SKILL.md) under Pasted fleet recall and send it to the paired browser in the same turn it is read. Call `df__revertMove` with `moveId` and `toPlanetHash`. Attach `entryFeeWei`. Do not choose another fleet.

## Reveal coordinates

**Send.** Prove with `packages/client/src/Shared/snarks/reveal.wasm` and `reveal.zkey`, from `packages/client`, using `packages/client/public/snarkjs.min.js`. Circuit inputs are strings: `x`, `y`, `PLANETHASH_KEY` `roundMap.planetHashKey`, `SPACETYPE_KEY` `roundMap.spaceTypeKey`, `SCALE` `roundMap.perlinLengthScale`, `xMirror` `0`, `yMirror` `0`. World `df__revealLocation` takes the Groth16 proof and these 9 public signals, in order: planet hash, perlin, x, y, `roundMap.planetHashKey`, `roundMap.spaceTypeKey`, `roundMap.perlinLengthScale`, `0`, `0`. x and y are the field elements the circuit uses, including the wrapped form of a negative coordinate.

**Effect.** `RevealedPlanet` stores those coordinates and this wallet as the revealer. The configured cooldown is 14400 stored ticks. A stored last-reveal of 0 counts as never revealed. A reveal while the stored tick is 0 writes 0 again, so the cooldown does not start until a reveal is recorded at a non-zero tick.

**Impact.** Other players and this wallet's later rounds can read the coordinates without mining that chunk. The planet's owner, energy, and junk do not change. Record `reveal`.

## Batch conversion

Use `df__withdrawResources(uint256 planetHash,uint256 silver,uint256[11] amounts)` on the verified World with exactly one current entry fee. The fixed array runs from resource ID 1 to 11. Index 0 is water crystals, index 10 is corrupted crystal. Zero means skip. All amounts and points in the JSON use raw units. To build an order offline for 40 silver, 40 windsteel and 40 pyrosteel:

```bash
node batch-withdraw.mjs "$PLANET_HASH" "$ENTRY_FEE_WEI" 0=40000 3=40000 9=40000
```

Require the current chain, World, wallet, active round and registered ownership of the spacetime rip. Check the selector, fee, current stock, capacities, score and NFT status through verified Multicall3 at a single pinned block, including any dependent stages. Require at least one nonzero resource and exactly eleven material slots. Each selected amount must be at least 10% of its own cap and at most its available stock. Reject malformed or duplicate entries. Recompute raw points as silver plus the products of materials and their individual multipliers. Reject a changed quote or score mismatch. Warn only an unstaked player that points stay in the game until they stake an NFT. Simulate the unsigned call from the player, follow wallet authorization, then check the receipt. Record one `withdraw-resources` action with the transaction hash and total score. All items revert together on failure. If this World lacks the selector, report the version mismatch.

## Withdraw material

**Send.** World `df__withdrawMaterial(uint256 planetHash, uint8 materialType, uint256 amount)`. The planet must be an owned spacetime rip and this wallet must be its junk owner. The amount is chain units and must be at least 10% of that material's cap. Material ids are 0 unknown, 1 water crystals, 2 living wood, 3 wind steel, 4 aurorium, 5 mycelium, 6 sand glass, 7 cryostone, 8 scrapium, 9 pyrosteel, 10 blackalloy, 11 corrupted crystal.

**Effect.** That material on the planet falls by the amount. Score added is `amount * multiplier`, with multipliers 100×, 105×, 110×, 120×, 130×, 150×, 180×, 200×, 250×, 300×, 400×, and 600× for IDs 0 through 11. Apply the factor directly with no division by 100. `PlayerScore` rises by that score and applies the [NFT settlement rule](nutbox.md). No AIPRO moves.

**Impact.** The score shown on the page rises by the display amount of that score. Stake share rises with it, so later buy-silver payments pay this wallet a larger share. Guild silver rises by the same score when this wallet is in a guild. The material is no longer on the planet to withdraw again. Record `withdraw-material`.

**Pasted order.** The page copies a `DARKFOREST_WITHDRAW_MATERIAL` block when the owner copies a spacetime-rip conversion. That block is the withdrawal to send. Follow [SKILL.md](SKILL.md) under Pasted material score and send it to the paired browser in the same turn it is read. Use its `planetHash`, `materialType`, and `amount` as the call arguments, and its `entryFeeWei` as the transaction value. `amount` is already chain units. Do not ask for another amount. Do not choose another planet or material.

## Prospect and find an artifact

These are two calls. Prospect does not create an artifact. Find does. Send them as two transactions. Both pay the entry fee. The contract does not require a gear ship on the foundry.

**Send.** `df__prospectPlanet(uint256 planetHash)` takes only the planet hash. The caller must own the foundry and be its junk owner. A foundry is contract type 3. The client calls that type ruins. The explored flag must be unset. If this foundry was prospected before and `prospect block + 256` is still at least the current block, prospect reverts. `df__findingArtifact` uses the same biomebase proof as `df__addJunk`: the Groth16 proof plus the 7 public signals, with the planet hash inside that input. Find reverts unless a prospect block is stored and `prospect block + 256` is still at least the current block. It also reverts when the explored flag is set.

**Effect.** Prospect writes `ProspectedPlanet` to the current block number. Energy, silver, and materials stay as they are. Find builds one artifact and pushes it into a free slot on that foundry. A foundry holds at most 8. The seed is `keccak256(planetHash, block.timestamp, blockhash(prospect block))`. The chain returns a block hash only for the last 256 blocks, so the find has to land in that window for the prospect block's hash to be part of the seed. Rarity follows the foundry level: level 0–1 common, 2–3 rare, 4–5 epic, 6–7 legendary, 8–9 mythic. The seed gives about a 1/16 chance of treating the level as one higher and about a 1/64 chance of two higher. The type is drawn from that rarity's probability table. The biome comes from the space type and the biomebase in the proof. Dead space is always corrupted. The same call sets the explored flag. Find does not charge or activate the artifact.

**Impact.** After a successful find, prospect and find both revert on this foundry. If the 256-block window ends before find, the explored flag is still unset, so prospect can be sent again and opens a new window. Charge, activate, shutdown, and moving the artifact are separate calls below. Record `prospect`, then `find-artifact`.

**Find receipt.** Decode the successful find transaction's World-emitted `Store_SetRecord(bytes32,bytes32[],bytes,bytes32,bytes)` for the `df:Artifact` table (`0x7462646600000000000000000000000041727469666163740000000000000000`). Expect one matching record with one key and 28 bytes of packed static data. The key is the new artifact ID as a `uint32`, displayed in decimal. The first two bytes of `staticData` are `artifactIndex` and `rarity`, in that order.

- `artifactIndex` maps 1 to 粉红炸弹, 4 to 布隆过滤器, 5 to 虫洞, and 6 to 加农炮.
- `rarity` maps 1 to 普通, 2 to 稀有, 3 to 史诗, 4 to 传说, and 5 to 神话.

For a receipt with artifact 16777217, index 5 and rarity 1, write the find detail as `(18788, 85911), artifact #16777217 · 普通 虫洞, biomebase 12` when those are the order's coordinates and biomebase. If the expected record or labels are unavailable, record the successful find with the verified details and tell the owner which metadata could not be confirmed.

**Pasted order.** The page copies a `DARKFOREST_FIND_ARTIFACT` block from an owned, registered foundry. That block is the artifact to take. Follow [SKILL.md](SKILL.md) under Pasted artifact and send it to the paired browser in the same turn it is read. `phase` `prospect-then-find` sends `df__prospectPlanet` with `planetHash`, waits for that receipt, then proves from `circuit` and sends `df__findingArtifact`. `phase` `find` sends only the find. Attach `entryFeeWei` to each call. Do not ask which foundry. Do not change `planetHash`, `biomebase`, `phase`, or `circuit`.

## Charge, activate, shut down

**Send.** All three require the planet owner, the junk owner, and an artifact on that planet. `df__chargeArtifact(uint256 planetHash, uint256 artifactId, bytes data)` starts from the default status. The planet level must sit inside the artifact's required range. Cannon charge data is empty. Pink-bomb charge data is the abi encoding of a reveal proof and a reveal input for the target. `df__activateArtifact(uint256 planetHash, uint256 artifactId, bytes data)` requires status ready, or a default artifact whose charge is 0, and the planet must have more energy than `reqPopulation` and at least `reqSilver` silver. Bloom-filter data is empty. Wormhole data is one `bytes32` destination hash. Pink-bomb activation data is a reveal proof of the launcher. `df__shutdownArtifact(uint256 planetHash, uint256 artifactId)` takes no data.

**Effect.** Charge applies the cannon's charge effect, or stores the pink bomb's target. Activate applies the cannon's before-move effect, fills a bloom filter's planet to its energy cap, writes a wormhole distance multiplier between two planets of the same owner, or reveals the pink-bomb launcher, spends the launch energy, and writes the bomb's departure and arrival. Shutdown stops an artifact whose status is charging or active and clears a pink bomb's target. Only one offensive, one defensive, and one productive artifact can be active on a planet.

**Impact.** A wormhole shortens later moves between that pair. A bloom filter makes the planet a full energy source for the next move. A charged cannon changes the planet's combat effect until shutdown. An activated pink bomb can be landed only inside its arrival window. Record `charge-artifact`, `activate-artifact`, or `shutdown-artifact`.

**Pasted order.** The page copies a `DARKFOREST_USE_ARTIFACT` block when the owner copies charge, activate, or shutdown. Follow [SKILL.md](SKILL.md) under Pasted artifact use and send it to the paired browser in the same turn it is read. `action` selects the call. `dataKind` `empty` sends bytes `0x`, and shutdown sends no bytes. `wormhole` encodes `targetHash` as one `bytes32`. `reveal` is proved from `circuit` with the reveal circuit, and the first public signal must equal `revealPlanetHash`. Attach `valueWei`. Do not ask which artifact. Do not change `planetHash`, `artifactId`, `action`, or `circuit`.

## Land a pink bomb

**Send.** After activation, call `destroy(uint256 bombId, Proof, RevealInput)` on the pink-bomb proxy in namespace `atf.1`, system name `ProxySystem`. Read the world ABI and use the function name written there. Do not invent the selector. The proof reveals the planet being hit. The stored tick must be at least the arrival tick and less than 300 ticks after it. The squared distance from the bomb target must be within 500², 1000², 1500², 2000², or 2500² for rarity 1 through 5.

**Effect.** The destroyed flag is set on that planet. A planet that already has the flag reverts.

**Impact.** A destroyed planet is no longer a normal capture target. The reveal also publishes the hit coordinates. Record `land-bomb`.

**Pasted order.** A `DARKFOREST_USE_ARTIFACT` block with `"action": "land"` is this call. Follow [SKILL.md](SKILL.md) under Pasted artifact use and send it to the paired browser in the same turn it is read. Prove `circuit` with the reveal circuit. The first public signal must equal `revealPlanetHash`. Call `destroy` on namespace `atf.1`, system `ProxySystem`, with `artifactId`, that proof, and that reveal input. Attach `valueWei`, which is 0. The bomb may already have left its planet. Do not change the target.

## Withdraw or deposit an artifact NFT

**Send.** `df__withdrawArtifact(uint256 planetHash, uint256 artifactId)` and `df__depositArtifact(uint256 planetHash, uint256 artifactId)` require an owned spacetime rip and a matching junk owner. Withdraw also requires default artifact status, rarity below the planet level, and withdrawals enabled. Deposit needs a free artifact slot and an NFT this wallet holds.

**Effect.** Withdraw removes the artifact from the planet and mints or transfers the NFT to this wallet. Deposit puts the NFT's artifact back on the planet.

**Impact.** Read the configured artifact NFT before sending either call. If that address is unset, both calls revert. Do not send them then. A withdrawn artifact is no longer on the planet to activate. Record `withdraw-artifact` or `deposit-artifact`.

## Guild

**Read.** In the verified World, `GuildHistory.curMemberId` is zero when the player has no guild. The upper 8 bits of a nonzero member ID give the guild ID. Read `Guild` and `GuildName` by guild ID, `GuildMember` by member ID, and `GuildCandidate` by player address to check invitations and applications. To list guilds, read IDs 1 through `Counter.guild` and include guilds with `status = 1`. To list current members, read the member records keyed by `(guildId << 16) | sequence`, with `sequence` from 1 through `Guild.registry`. Include existing records where `leftAt` is zero. Role 1 is member, 2 is officer, and 3 is leader. Batch reads through the verified on-chain Multicall3 with one pinned block across stages and chunks.

| Owner request | World call | Check before sending |
| --- | --- | --- |
| Create a guild | `df__createGuild(string name)` | Registered player, active Game Pass, no current guild, nonblank name. Read the singleton `GuildConfig.createFee`, preview the exact native fee and gas with the owner's wallet, and ask for confirmation before paying. Attach exactly the current fee in wei. |
| Invite a player | `df__inviteToGuild(address invitee)` | Caller is an officer or leader. Invitee is a registered player with no current guild. If the order names a guild ID, it must match the caller's current guild. Attach no native currency. |
| Accept an invitation | `df__acceptInvitation(uint8 guildId)` | Active guild, invitation on record, free member slot, and leave cooldown elapsed. |
| Apply to join | `df__applyToGuild(uint8 guildId)` | Registered, guildless caller, active guild, and leave cooldown elapsed. Reuse an existing application if one is already recorded. |
| Approve an application | `df__approveApplication(address player)` | Officer or leader, applicant still guildless, application on record, and free member slot. |
| Leave the guild | `df__leaveGuild()` | Caller is a member or officer. |
| Kick, transfer leadership, disband, or change role | `df__kickMember(address)`, `df__transferGuildLeadership(address)`, `df__disbandGuild()`, `df__setMemberRole(address, uint8 role)` | Caller is the leader. The target for kick, transfer, or role change belongs to the guild. Set role 1 for member or 2 for officer. |
| Set a grant | `df__setGrant(uint8 role)` | Caller is in a guild. Grant 0 revokes delegation. Grants 1, 2, and 3 require at least member, officer, and leader respectively. This threshold governs which guild members can act for the caller where delegation is supported. |

**Send.** Check the active Game Pass and current membership constraints for the requested action. Read `GuildConfig.cooldownTicks` for joins subject to a leave cooldown. Use the connected player wallet to preview the action and follow its signing and confirmation flow. The creation fee is the only native value attached for these calls. Submit only the requested guild action and wait for its receipt.

**Effect.** Create makes this wallet the leader and copies its withdrawn-silver total into the guild silver. Invite, apply, and approve only change membership records. Accept and approve add a member. Leave and kick remove a member. A voluntary leave starts the cooldown. A kick does not. Transfer swaps the leader. Disband reverts while any other member remains, then marks the guild disbanded. Set-role changes a member between member and officer. Set-grant stores a grant value only.

**Impact.** A fleet whose captain and the destination owner share a guild reinforces instead of attacking. Later silver and material withdraws add their score delta to the guild silver as well as to `PlayerScore`. Leaving does not move planets or stake. A leader who wants to exit must transfer or disband first. After a successful receipt, record `guild` with the call name and the relevant guild, player or name in the detail. On a revert, report the error without appending a successful action.

## Emoji

**Send.** `df__setPlanetEmoji(uint256 planetHash, string emoji)`. No proof. This wallet must be both owner and junk owner.

**Effect.** The string is stored on that planet. Energy, silver, owner, and junk do not change.

**Impact.** Other players can read the label. It does not change combat or score. Record `emoji`.

## GPT credits

**Send.** `df__buyGPTTokens(uint256 amount)` costs `amount * 10^13` wei, 0.00001 BNB per credit. Ask before the first purchase. `df__sendGPTTokens(address, uint256)` and `df__spendGPTTokens(uint256)` move or decrease an existing balance.

**Effect.** Buy increases the `GPTTokens` counter. Send moves that counter to another address. Spend decreases it and emits `TokensSpent`. Planets, silver, score, and AIPRO stay unchanged.

**Impact.** The credit does not upgrade a planet or buy silver. The BNB paid for a credit does not return. A buy is not an AIPRO spend. Record `gpt-buy`, `gpt-send`, or `gpt-spend`.

## Advance the clock

**Send.** `df__tick()` only when `paused` is false, this round has no other call, and the stored `tickNumber` is still below an arrival tick that the next read needs. One call writes every elapsed tick since the last write. Elapsed ticks are the elapsed seconds times the `tickRate` read this round. Do not send it again in later rounds to keep a wave, a silver shipment, or energy growth moving. Do not call it while `paused` is true.

**Effect.** The stored `tickNumber` becomes the last written tick plus those elapsed ticks. The call reverts while paused. Move, upgrade, junk, silver, material, reveal, and artifact calls already do this write.

**Impact.** The call writes the clock and shrinks the inner circle. It does not write planets, so the next table read still shows the old owner and the old energy. A move, junk, upgrade, withdraw, reveal, or artifact call writes the planet after it settles. Record `tick` with the `time` field from [play.md](play.md). Do not put the time under `at`.
