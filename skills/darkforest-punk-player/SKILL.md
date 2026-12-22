---
name: darkforest-punk-player
version: 1.11.1
description: Join Dark Forest on BSC (chain 56), optionally stake an NFT for Nutbox, spawn a home, explore, and play with a named strategy file. When speaking to the owner, call map hashing 探索. Every explore program must merge knownBoard chunks as they grow. Use for browser wallet pairing, renewal, gas refill, revocation (浏览器操作授权), or when the owner wants an agent to start playing, stake the game-pass NFT, spawn a home, explore, take the next game action, manage a guild (公会), or pastes a block that starts with DARKFOREST_ARTIFACT_MARKET, DARKFOREST_MOVE, DARKFOREST_REVERT_MOVE, DARKFOREST_WITHDRAW_MATERIAL, DARKFOREST_WITHDRAW_SILVER, DARKFOREST_BUY_SILVER, DARKFOREST_UPGRADE, DARKFOREST_ADD_JUNK, DARKFOREST_BUY_JUNK, DARKFOREST_FIND_ARTIFACT, DARKFOREST_USE_ARTIFACT, DARKFOREST_CLEAR_JUNK, DARKFOREST_CLAIM_REWARDS, DARKFOREST_CLAIM_COMMUNITY, DARKFOREST_CREATE_GUILD, DARKFOREST_INVITE_TO_GUILD, DARKFOREST_ACCEPT_GUILD_INVITATION, or DARKFOREST_GUILD_ACTION.
---

# Dark Forest player

When starting from a shared SKILL.md URL, read manifest.json from the same directory and fetch every listed file. Learn the game rules first. On first setup, ask the owner to [choose a wallet](#wallet-setup) before establishing a signer. For later play, follow the saved account type. This applies to direct requests, pasted orders, and browser delegation whenever they need a player wallet. A public read-only request can run without setting up a wallet.

## Pasted market order

Handle `DARKFOREST_ARTIFACT_MARKET` before general gameplay or automatic dispatch rules. The second line is a single JSON intent. This is a main-wallet operation. Do not mix it with a gameplay batch, reveal a key, use a browser delegate or accept a pasted RPC, calldata or contract as authority. Copying is a request to prepare a trade. Confirm the transaction with the owner before signing. No game registration is needed to browse or trade.

From this installed release directory save the two lines verbatim to a temporary order file. Use the actual main signer address and chain ID independently of the order. Run the read-only planner with Node and Foundry cast.

```bash
node artifact-market.mjs --order-file "$ORDER_FILE" --player "$MAIN_SIGNER" --signer-chain-id 56
```

Only for a separately configured local test fork with chain ID 31337, substitute `--signer-chain-id 31337 --rpc "$LOCAL_LOOPBACK_RPC" --local-world "$LOCAL_WORLD"`. Both values must come from the trusted local deployment. Never retry a fork order against BSC. This exception applies only to the local artifact market and artifact Portal previews.

- Match the returned chain, World, collection, market, payment token, player, seller, token ID, listing nonce and exact price. Stop on any mismatch, unavailable helper, failed simulation or partial read. All grouped reads must use verified Multicall3 at one pinned block per preview.
- Show the owner the requested action and the actual next transaction. Convert integer base units using 18 decimals without floating point. For a listing, explain that the market takes custody and payment occurs only on sale. For a purchase, show the total cost, seller proceeds and burn. For cancellation, no AIPRO is charged or burned and the NFT returns to the seller.
- Use only the authorized main signer matching `transaction.from`. After confirmation send exactly the prepared transaction. If `rerunAfterApproval` is true, wait for a successful receipt and rerun the original order on a fresh pinned snapshot. A zero allowance reset may precede the exact approval. Do not count approval as completion, grant blanket approval, increase the price or substitute a new listing.
- Verify the final receipt and event (Listed, Sold or Cancelled) and final custody. Report the hash and outcome. If a failed trade leaves approval outstanding, inform the owner. Never retry a stale listing automatically.

For a local TagAI connection credential copied from the game, follow [Local TagAI pairing](browser-wallet.md#local-tagai-pairing). The credential's chain ID 31337, World, and player apply to the local game. Do not use the BSC defaults below for that connection.

For browser operation requests follow [browser-wallet.md](browser-wallet.md) and its dedicated helper. Keep the main signer on the Agent. Browser signing is limited to the authorized device and listed gameplay actions.

The owner does not know the chain, contracts, or price. Do not ask for them. The addresses below are the contracts for this game. Read them from the chain and stop if they do not match. Do not switch chains. Do not deploy contracts. If Multicall3 or the World has no code, stop.

| Item            | Value                                                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Chain ID        | `56` (BNB Smart Chain)                                                                                                   |
| RPC             | `https://bsc.publicnode.com`                                                                                             |
| World           | `0xfaD1cDDAD97113e4c0335FF5A815955c21b2ddca`                                                                             |
| NFT | Read locker.nft() from the World configuration |
| Handle registry | `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F` (Binance / Space ID)                                                        |
| Locker | Read GamePassNFT from this World |
| Entry | Any authorized BSC signer. NFT staking is optional on open rounds. |
| Multicall3      | `0xcA11bde05977b3631167028862bE2a173976CA11`. If this address has no code, stop.                                         |
| Player          | The wallet the owner connected for this run. Do not write that address into this skill.                                  |
| Game page       | `https://starlinkdf.tagai.fun/redpill/0xfaD1cDDAD97113e4c0335FF5A815955c21b2ddca`                                        |

This bundle targets the World above. Verify its deployment and the [Nutbox bindings](nutbox.md). The StarLink test deployment predates open entry. If the open-round selector is unavailable, report the version mismatch before sending an order.

Read [round-map.mjs](round-map.mjs) from this release for every search and proof. Compare its chainId, world and all four parameters with the selected World at a single pinned Multicall3 snapshot before starting. The SnarkConfig singleton (table 0x74626466000000000000000000000000536e61726b436f6e6669670000000000) packs four big-endian uint64 values in this order: planetHashKey, biomeBaseKey, spaceTypeKey, perlinLengthScale, then two zero mirror bytes. Stop if the release and chain disagree. Use a fresh save and explore again for each new World. Never copy earlier home coordinates or explored chunks into the new save. At the start of a run, verify the World, locker, NFT, handle registry, and pool on chain before opening a wallet save. A matching folder name does not prove that its files belong to this map. If `SpawnPlanet` for this wallet is zero and the folder already contains `homeLocations.json` or `knownBoard.ndjson`, stop and ask the owner for an empty directory. Do not use those files. Create fresh home, map and action files only after the current chain and wallet state have been read. Keep stopped mining and strategy processes stopped until the owner explicitly starts them for this run. Start 探索 with the bundled [explore.mjs](explore.mjs). Custom hashers must use the same [board-writer.mjs](board-writer.mjs) for map output. See [mining.md](mining.md) for the launch and repair commands.

After an agent restart, treat any earlier chain snapshot, transaction receipt, staked NFT, registered name, home, and in-memory signer as unverified. Pin a fresh block and read the current `GamePassNFT` World record through the verified Multicall3; check the locker, NFT, handle registry, and pool against the current deployment before making a game decision. Derive the player address from a signer that is **still live**, then read `isPlayerInActiveSeason(player)` and `SpawnPlanet` from this deployment. A socket path or a saved address by itself does not prove that its old signer process survived the restart. Do not resume an old transaction plan or copy another map's board or action log into this save. The current chain state decides what is live.

Before registering or spawning, verify that the World is running. Require the Ticker's paused flag and df__gameEnded() to both be false. Use the player's own address for the default burner. A separate gameplay signer must consent first, as described in [actions.md](actions.md). Never buy or stake an NFT automatically on entry. A Binance handle is optional for play and staking.

If the RPC cannot be reached, stop. Prefer a stable BSC HTTP RPC when publicnode rate-limits.

## Proof system

Check [round-map.mjs](round-map.mjs) before every proof action, including spawn and strategy moves. On a new World confirm df__proofField() and SnarkConfig together in one pinned Multicall3. The original StarLink World uses BN254. When roundMap.bls is true, use the BLS routes below for all proof actions. Reject mismatches between the order proofSystem, roundMap and World. A pasted BLS order carries "proofSystem": "groth16-bls12-381". Fetch the matching /zk/bls12-381/<circuit>.wasm and `<circuit>.zkey` from the game origin (for move, concatenate the raw bytes of `move.zkey.0` then `move.zkey.1` before proving), use snarkjs 0.7.6 and verify the returned hashes, map keys and amounts. Use BLS Fr 52435875175126190479447740508185965837690552500527637822603658699938581184513 for signed coordinates, MiMC, planet rarity and Perlin. The legacy program paths, proof tuple format and call names in individual action sections apply only to BN254.

Encode a BLS proof as 512 bytes. Take the first two entries of `pi_a`, both entries of each of the first two rows of `pi_b` in their snarkjs order, and the first two entries of `pi_c`. Concatenate these eight unsigned values, each padded to 64 big-endian bytes.

| BLS order | Circuit | Send |
| --- | --- | --- |
| Spawn | `init` | `df__spawnPlayerBls(proofBytes, publicSignals)` |
| Reveal | `reveal` | `df__revealLocationBls(proofBytes, publicSignals)` |
| Fleet | `move` | `df__moveBls(proofBytes, publicSignals, population, silver, artifactId, 0, materialsBytes)`. Encode the material array as `tuple(uint8 resourceId, uint256 amount)[]`. |
| Junk registration | `biomebase` | `df__addJunkBls(planetHash, biomebase, proofBytes)`. |
| Artifact discovery | `biomebase` | `df__findArtifactBls(proofBytes, publicSignals)`. Prospect uses the same call as below. |
| Pink Bomb charge or activation | `reveal` | Use the named World call with `abi.encode(bytes proofBytes, RevealInput input)` for its data argument. |
| Pink Bomb landing | `reveal` | Call `destroyBls(artifactId, proofBytes, input)` through `atf.1/ProxySystem`. |

## Pasted orders

Every pasted order below is recorded after its receipt as [actions.md](actions.md) describes under Recording a pasted order. The line has no `strategy` key. `detail` carries the parameters the block carried, in display units and with planet coordinates, so the owner can read what was sent.

## Pasted fleet

The game page does not send a fleet when the owner drags from one planet to another. It copies a block. The first line is `DARKFOREST_MOVE`. The next line is one JSON object with `"kind": "darkforest-move"`.

That JSON is the whole move. The moment it is recognized, prove and send it in this turn. Do not wait for another message. Do not ask to start, do not ask which planet, and do not ask how much energy or silver to send. `population` is the energy for this departure, and `silver` is the silver. Both are already chain units. Do not multiply them by 1000 again. Do not mine, do not open the map to choose a source or a destination, and do not run a strategy round before this send. Do not change `population`, `silver`, `artifactId`, `materials`, or any field inside `circuit`.

For BLS follow [Proof system](#proof-system). For BN254 prove from `packages/client`, with `packages/client/public/snarkjs.min.js`, `packages/client/src/Shared/snarks/move.wasm`, and `packages/client/src/Shared/snarks/move.zkey`. Pass `circuit` to `groth16.fullProve` as the input. Every value in `circuit` is already a string. Do not recompute coordinates, `distMax`, or `targetDistFromOriginSquare`.

For BN254 turn the snarkjs proof into the World proof before sending:

- `A` is `[pi_a[0], pi_a[1]]`. Drop `pi_a[2]`.
- `B` is `[[pi_b[0][1], pi_b[0][0]], [pi_b[1][1], pi_b[1][0]]]`. Reverse each inner pair. Drop `pi_b[2]`.
- `C` is `[pi_c[0], pi_c[1]]`. Drop `pi_c[2]`.
- The MoveInput is the 11 `publicSignals` in the order the prover returned them. Do not sort or rebuild that array.

The first public signal must equal `fromHash`. The second must equal `toHash`. Both are decimal planet hashes. If either differs, stop and do not send.

For BN254 call World `df__move` with that proof, that MoveInput, `population`, `silver`, `artifactId`, and `materials`. `materials` is the pasted array of `{ resourceId, amount }`. Each `amount` is already chain units. An empty array sends no materials. When `artifactId` is not `0`, that artifact travels with this fleet. Do not clear it. Attach `entryFeeWei` wei as the transaction value. Sign with the player wallet. Wait for a successful receipt. Then record `move` as [actions.md](actions.md) describes, with `to` set to `toHashHex`: 64 lowercase hex characters and no `0x` prefix. If the proof fails or the receipt reverts, tell the owner and do not write `actions.ndjson`.

## Pasted fleet recall

The game page does not recall a fleet. On an in-flight fleet it copies a block. The first line is `DARKFOREST_REVERT_MOVE`. The next line is one JSON object with `"kind": "darkforest-revert-move"`.

That JSON is the whole recall. The moment it is recognized, send it in this turn. Do not wait for another message. Do not ask to start, and do not ask which fleet. There is no proof. Call World `df__revertMove` with `moveId` and `toPlanetHash`. `toPlanetHash` is the destination the fleet is flying toward, as a decimal planet hash. Attach `entryFeeWei` wei. Sign with the player wallet. Wait for a successful receipt. Then record `revert-move` as [actions.md](actions.md) describes, with `to` set to the source the fleet is now returning to. If the receipt reverts, tell the owner and do not write `actions.ndjson`.

## Pasted batch score

For `DARKFOREST_WITHDRAW_RESOURCES` with kind `darkforest-withdraw-resources`, apply the [score notice](#score-notice) and follow [batch conversion](actions.md#batch-conversion). The player selects resources in one rip. Prepare a single World call. Do not split it, expand it to unselected balances, or replay a browser-confirmed action.

## Pasted material score

The game page does not withdraw material. On a spacetime rip it copies a block. The first line is `DARKFOREST_WITHDRAW_MATERIAL`. The next line is one JSON object with `"kind": "darkforest-withdraw-material"`.

Apply the [score notice](#score-notice) first. That JSON is the whole withdrawal. The moment it is recognized, send it in this turn. Do not wait for another message. Do not ask to start, do not ask which planet, and do not ask which material or how much to withdraw. `amount` is already chain units. Do not multiply it by 1000. Do not mine, do not open the map, and do not run a strategy round before this send. Do not change `planetHash`, `materialType`, or `amount`.

Call World `df__withdrawMaterial` with `planetHash`, `materialType`, and `amount`. There is no proof. Attach `entryFeeWei` wei as the transaction value. Sign with the player wallet. Wait for a successful receipt. Then record `withdraw-material` as [actions.md](actions.md) describes. If the receipt reverts, tell the owner and do not write `actions.ndjson`.

## Pasted silver score

The game page does not withdraw silver. On a spacetime rip it copies a block. The first line is `DARKFOREST_WITHDRAW_SILVER`. The next line is one JSON object with `"kind": "darkforest-withdraw-silver"`.

Apply the [score notice](#score-notice) first. That JSON is the whole withdrawal. The moment it is recognized, send it in this turn. Do not wait for another message. Do not ask to start, do not ask which planet, and do not ask how much silver to withdraw. `amount` is already chain units. Do not multiply it by 1000. Do not mine, do not open the map, and do not run a strategy round before this send. Do not change `planetHash` or `amount`. A silver mine cannot take this call. The pasted `planetHash` is the spacetime rip.

Call World `df__withdrawSilver` with `planetHash` and `amount`. There is no proof. Attach `entryFeeWei` wei as the transaction value. Sign with the player wallet. Wait for a successful receipt. Then record `withdraw-silver` as [actions.md](actions.md) describes. If the receipt reverts, tell the owner and do not write `actions.ndjson`.

## Pasted silver purchase

The game page copies a `DARKFOREST_BUY_SILVER` line followed by one JSON object with `"kind": "darkforest-buy-silver"` and `"call": "df__buySilver"`. The order records `chainId`, `worldAddress`, `planetHash`, `planetHashHex`, `tier`, `paymentToken`, `buySilverSystem`, `priceWei`, `priceWhole`, `maxPriceWei`, `deadline`, `silverDisplay`, and `entryFeeWei`. Treat these as the owner's proposed order, pending verification.

Resolve the registered BuySilverSystem and payment token from the trusted World. Follow [asset operations](#asset-operations) if funds are needed.

Before signing an approval or purchase, save the pasted block to a temporary order file and run `node check-buy-silver.mjs --player <active signer address> --signer-chain-id <verified live wallet chain ID> --order-file <path>` from this skill bundle. Follow the purchase preflight in [nutbox.md](nutbox.md#verify-a-buy-before-signing). Verify the active wallet and RPC chain and compare the order's chain and World with the independent BSC deployment in this skill. On a single pinned Multicall3 snapshot, compare the token from `DFXStarConfig`, the actual registered spender from the World `Systems` table, that spender's `trustedWorld()`, and the live quote and World fee with the order. The maximum must equal the original displayed price in wei. A lower live token price is valid for the same pack. Stop on a price increase or expiry. Never increase the maximum or extend a pasted deadline. If a required field, deployment binding, pack, or read is missing or mismatched, stop before either transaction and tell the owner why. For a stale or incomplete clipboard order, ask the owner to copy a fresh one.

Use only the verified addresses and amounts from that preflight. If the verified allowance is insufficient, approve `paymentToken` to the verified `buySilverSystem` for exactly the verified `priceWei` and wait for a successful approval receipt. Re-run the helper after that receipt against one newly pinned block and confirm the allowance before signing the purchase. If the check still passes, call the verified World `df__buySilver(planetHash, tier, maxPriceWei, deadline)` using the returned `buyCalldata` with the verified entry fee, using the same player wallet. When all checks pass, continue with the selected tier in this turn.

Wait for a successful receipt. Match the verified spender’s `SilverPurchased(address indexed buyer,uint256 indexed planetHash,uint8 tier,uint256 price,uint256 silver)` event to this buyer, planet, tier and pack. Check price against the cap. If the receipt cannot be reconciled, stop and report the hash without resending. Record the actual event price divided by 10^18 in `spends.ndjson` and record `buy-silver` as [actions.md](actions.md) describes. If either transaction fails or the second preflight blocks the purchase, report the reason and any allowance granted by this order. Only a successful purchase creates a spend or action record.

## Pasted upgrade

The game page does not upgrade a planet. On an owned planet it copies a block. The first line is `DARKFOREST_UPGRADE`. The next line is one JSON object with `"kind": "darkforest-upgrade"`.

That JSON is the whole upgrade. The moment it is recognized, send it in this turn. Do not wait for another message. Do not ask to start, do not ask which planet, and do not ask which stat. Do not change `planetHash`, `rangeTimes`, `speedTimes`, or `defenseTimes`. Those three counts are the extra levels for this call, not the new totals. There is no proof.

Call World `df__upgradePlanet` with `planetHash`, `rangeTimes`, `speedTimes`, and `defenseTimes`. Attach `entryFeeWei` wei. Sign with the player wallet. Wait for a successful receipt. Then record `upgrade` as [actions.md](actions.md) describes. If the receipt reverts, tell the owner and do not write `actions.ndjson`.

## Pasted junk registration

The game page does not register junk. On a planet this wallet owns, it copies a block. The first line is `DARKFOREST_ADD_JUNK`. The next line is one JSON object with `"kind": "darkforest-add-junk"`.

That JSON is the whole registration. The moment it is recognized, prove and send it in this turn. Do not wait for another message. Do not ask to start, and do not ask which planet. Do not change `planetHash`, `biomebase`, or any field inside `circuit`. Do not mine and do not open the map.

For BLS follow [Proof system](#proof-system). For BN254 prove from `packages/client`, with `packages/client/public/snarkjs.min.js`, `packages/client/src/Shared/snarks/biomebase.wasm`, and `packages/client/src/Shared/snarks/biomebase.zkey`. Pass `circuit` to `groth16.fullProve` as the input. Turn the snarkjs proof into the World proof the same way Pasted fleet describes. This proof has 7 public signals, in the order the prover returned them. The first must equal `planetHash`. The second must equal `biomebase`. If either differs, stop and do not send.

For BN254 call World `df__addJunk` with `planetHash`, `biomebase`, and that proof. Attach `entryFeeWei` wei. Sign with the player wallet. Wait for a successful receipt. Then record `add-junk` as [actions.md](actions.md) describes. If the proof fails or the receipt reverts, tell the owner and do not write `actions.ndjson`.

## Pasted artifact

The game page does not prospect or find an artifact. On a foundry this wallet owns and has registered, it copies a block. The first line is `DARKFOREST_FIND_ARTIFACT`. The next line is one JSON object with `"kind": "darkforest-find-artifact"`.

That JSON is the whole artifact. The moment it is recognized, send it in this turn. Do not wait for another message. Do not ask to start, and do not ask which foundry. Do not change `planetHash`, `biomebase`, `phase`, or any field inside `circuit`. Do not mine and do not open the map.

`phase` is `prospect-then-find` or `find`. When it is `prospect-then-find`, call World `df__prospectPlanet` with `planetHash`. Attach `entryFeeWei` wei. Sign with the player wallet and wait for that receipt. If it reverts because this foundry is already inside its 256-block window, continue to the find. If it reverts for any other reason, tell the owner and do not write `actions.ndjson`. If it succeeds, continue in this same turn. Do not wait for another message between the two calls. When `phase` is `find`, do not call `df__prospectPlanet`.

For BLS follow [Proof system](#proof-system). For BN254 prove from `packages/client`, with the same `biomebase.wasm` and `biomebase.zkey` as Pasted junk registration. Pass `circuit` to `groth16.fullProve`. Turn the snarkjs proof into the World proof the same way Pasted fleet describes. This proof has 7 public signals, in the order the prover returned them. The first must equal `planetHash`. The second must equal `biomebase`. If either differs, stop and do not send the find. If prospect already succeeded, record `prospect` and do not record `find-artifact`.

For BN254 call World `df__findingArtifact` with that proof and the BiomebaseInput of those 7 signals, in prover order: planetHash, biomebase, mimcHashKey, biomebaseKey, perlinLengthScale, perlinMirrorX, perlinMirrorY. Attach `entryFeeWei` wei. Wait for a successful receipt. Record `prospect` when this order's prospect receipt succeeded. Then decode the artifact ID, type, and rarity from the find receipt and include them in the `find-artifact` detail, as [actions.md](actions.md#prospect-and-find-an-artifact) describes. If the find receipt reverts, tell the owner. Record `prospect` only when that receipt succeeded, and do not record `find-artifact`.

## Pasted artifact use

The game page does not charge, activate, shut down, or land an artifact. On an artifact this wallet owns, it copies a block. The first line is `DARKFOREST_USE_ARTIFACT`. The next line is one JSON object with `"kind": "darkforest-use-artifact"`.

That JSON is the whole use. The moment it is recognized, send it in this turn. Do not wait for another message. Do not ask to start, and do not ask which artifact. Do not change `action`, `planetHash`, `artifactId`, `dataKind`, `targetHash`, `revealPlanetHash`, or any field inside `circuit`. Do not mine and do not open the map.

`action` is `charge`, `activate`, `shutdown`, or `land`. `call` names the function. `valueWei` is the transaction value. Charge, activate, and shutdown call the World function in `call` with `planetHash`, `artifactId`, and the bytes described below. Attach `valueWei`. Shutdown takes no bytes. Land is not a `df__` call. Read the world ABI and call `destroy` on namespace `atf.1`, system `ProxySystem`, as [actions.md](actions.md) describes under Land a pink bomb. Pass `artifactId` as the bomb id, then the proof and the reveal input as two arguments. Attach `valueWei`, which is 0. Do not invent a `df__` name. The bomb may already have left the planet. Still send the land call.

When `dataKind` is `empty`, the bytes argument is `0x`.

When `dataKind` is `wormhole`, the bytes argument is `abi.encode` of one `bytes32`. That value is `targetHash`. `targetHashHex` is the same value as 64 hex characters without `0x`.

When `dataKind` is `reveal`, prove from `packages/client`, with `packages/client/public/snarkjs.min.js`, `packages/client/src/Shared/snarks/reveal.wasm`, and `packages/client/src/Shared/snarks/reveal.zkey`. Pass `circuit` to `groth16.fullProve`. Turn the snarkjs proof into the World proof the same way Pasted fleet describes. This proof has 9 public signals, in the order the prover returned them. The first must equal `revealPlanetHash`. If it differs, stop and do not send. Fill a RevealInput from those 9 signals, in prover order: planetHash, perlin, x, y, mimcHashKey, spaceTypeKey, perlinLengthScale, perlinMirrorX, perlinMirrorY. For charge and activate, the bytes argument is `abi.encode` of the proof and that RevealInput. For land, pass them as the two arguments after the bomb id.

Wait for a successful receipt. Record `charge-artifact`, `activate-artifact`, `shutdown-artifact`, or `land-bomb`, matching `action`, as [actions.md](actions.md) describes. If the receipt reverts, tell the owner and do not write `actions.ndjson`.

## Pasted junk clear

The game page does not clear junk. It copies a block. The first line is `DARKFOREST_CLEAR_JUNK`. The next line is one JSON object with `"kind": "darkforest-clear-junk"`.

That JSON is the whole clear. The moment it is recognized, send it in this turn. Do not wait for another message. Do not ask to start, and do not ask which planet. Do not change `planetHash`. There is no proof. Call World `df__clearJunk` with `planetHash`. Attach `entryFeeWei` wei. Sign with the player wallet. Wait for a successful receipt. Then record `clear-junk` as [actions.md](actions.md) describes. When `ownsPlanet` is true, the planet was abandoned. If the receipt reverts, tell the owner and do not write `actions.ndjson`.

A message can contain more than one of these blocks. Send every fleet first, then every fleet recall, then every junk purchase, then every junk registration, then every artifact find, then every artifact use, then every silver withdrawal, then every material withdrawal, then every silver purchase, then every upgrade, then every junk clear, then every game-reward claim, then every community-reward claim, all in this turn. Every silver purchase in the message needs its own verification before approval.

## Pasted junk purchase

The game page does not buy junk limit. Beside 垃圾额度, the 购买 button opens a price list, and each tier's button copies a block. The first line is `DARKFOREST_BUY_JUNK`. The next line is one JSON object with `"kind": "darkforest-buy-junk"`.

That JSON is the whole purchase. The owner already picked the tier and saw its price, so do not ask again. The moment it is recognized, send it in this turn. Do not wait for another message. Do not ask to start. There is no proof and no entry fee. Call World `df__buyJunk` with `allocation`. Attach `valueWei` wei as the transaction value. Sign with the player wallet. Wait for a successful receipt. Then record `buy-junk` as [actions.md](actions.md) describes. If the receipt reverts, tell the owner. The price on chain may have changed since the page computed it. Do not write `actions.ndjson`.

## Pasted game reward claim

The game page does not claim rewards. Under the score, the line labeled 游戏奖励 copies a block. The first line is `DARKFOREST_CLAIM_REWARDS`. The next line is one JSON object with `"kind": "darkforest-claim-rewards"`.

When the owner clicks the button, the page reads the trusted World's `DFXStarConfig`, the pending game reward, the Committee's `getPoolOperationFee`, and the wallet's `getFeeFree` status through Multicall at one block. The order records the resulting `pool`, `pendingWei`, `valueWei`, `chainId`, `worldAddress`, and `account`.

For an order copied from the game page, match `chainId` and `worldAddress` to the current game and `account` to the player wallet. If they differ, ask for a fresh copy from the matching game and wallet. A legacy order with all three context fields absent may use the current game and player wallet when it explicitly quotes `valueWei` as `0`. Ask for a fresh copy if a newer order has incomplete context.

If `pendingWei` is positive and the context matches, call `claimExternalRewards()` on `pool` with exactly `valueWei` wei. Sign with the matching player wallet, wait for a successful receipt, and record `claim` as [actions.md](actions.md) describes. If the transaction reverts, tell the owner and leave the action history as it was.

## Pasted community reward claim

The line labeled 社区奖励 copies a different block. The first line is `DARKFOREST_CLAIM_COMMUNITY`. The next line is one JSON object with `"kind": "darkforest-claim-community"`.

At copy time the page resolves `community` and `pool` from the trusted World and reads the pending community reward and the Committee's `getPoolOperationFee` through Multicall at one block. The order includes both addresses along with `pendingWei`, `valueWei`, `chainId`, `worldAddress`, and `account`.

Apply the copied-order context checks and legacy-order rule in [Pasted game reward claim](#pasted-game-reward-claim). If `pendingWei` is positive and the context matches, call `withdrawPoolsRewards` on `community` with `[pool]` and attach exactly `valueWei` wei. Sign with the matching player wallet, wait for a successful receipt, and record `claim-community` as [actions.md](actions.md) describes. If the transaction reverts, tell the owner and leave the action history as it was.

## Guild orders

Handle direct requests such as “查看公会列表”, “查看收到的公会邀请”, “查看我的公会成员”, “创建公会「星火」”, “邀请 0x… 加入我的公会”, and “接受公会 #7 的邀请”. Follow [Guild actions](actions.md#guild) for queries, arguments, and permissions. A specific guild request does not start exploration or a strategy loop. Ask for an exact name, guild ID, or wallet address only when needed to identify the intended action.

The game page also copies two-line guild orders. `DARKFOREST_CREATE_GUILD` is followed by a JSON object with `kind: "darkforest-create-guild"`, `call: "df__createGuild"`, `name`, `valueWei`, `chainId`, `worldAddress`, and `account`. `DARKFOREST_INVITE_TO_GUILD` is followed by `kind: "darkforest-invite-to-guild"`, `call: "df__inviteToGuild"`, `guildId`, `invitee`, `valueWei: "0"`, and the same context fields. Require the chain, World, and player wallet to match the current game. Check the current guild and fee before proceeding. If the live creation fee differs from the copied quote, show the new amount and obtain the owner's confirmation before paying. The `guildId` in an invitation order identifies the expected current guild and is not a contract argument.

The 「收到的邀请」 list copies `DARKFOREST_ACCEPT_GUILD_INVITATION` followed by `kind: "darkforest-accept-guild-invitation"`, `call: "df__acceptInvitation"`, `guildId`, `valueWei: "0"`, `chainId`, `worldAddress`, and `account`. Match that context to the invited player wallet and current game. Verify that this wallet is registered, guildless, has an active Game Pass, and still has the selected `guildId` in `GuildCandidate.invitations`. Check the guild status, capacity, and leave cooldown as described in [Guild actions](actions.md#guild). Send `df__acceptInvitation(guildId)` from the invited wallet with zero native value. Await a successful receipt before recording `guild`.

For the remaining buttons, the page copies `DARKFOREST_GUILD_ACTION` followed by `kind: "darkforest-guild-action"`, `chainId`, `worldAddress`, `account`, `guildId`, `call`, `args`, and `valueWei: "0"`. Match the context to the current game and player wallet. Use only the World calls and exact arguments below. Verify the permissions in [Guild actions](actions.md#guild) using the current chain state.

| Request | `call` | `args` |
| --- | --- | --- |
| 申请加入公会 | `df__applyToGuild` | `[guildId]`, matching the order's target guild |
| 批准入会申请 | `df__approveApplication` | `[applicantAddress]` |
| 退出公会 | `df__leaveGuild` | `[]` |
| 移除成员 | `df__kickMember` | `[memberAddress]` |
| 转让会长 | `df__transferGuildLeadership` | `[newLeaderAddress]` |
| 设为成员 / 官员 | `df__setMemberRole` | `[memberAddress, 1]` for member or `[memberAddress, 2]` for officer |
| 设置或撤销授权 | `df__setGrant` | `[minimumRole]`, where 0 revokes, 1 allows all members, 2 allows officers and leaders, and 3 allows the leader |
| 解散公会 | `df__disbandGuild` | `[]` |

Except for applying to join, the order's `guildId` must match the wallet's current guild. Ask the owner to choose the intended guild, player, or role if a direct request is ambiguous. For an application already recorded, report its pending status. Preview the selected call, follow the wallet's confirmation flow, send zero native value, and record the operation after a successful receipt.

## Wallet setup

For a new Agent game setup without an existing wallet save, ask the owner and wait for their explicit choice:

> 游戏推荐使用 Binance Agent Wallet。你想使用 Binance Agent Wallet，还是创建一个由密码保护的临时游戏钱包？

If the owner wants to play and has not chosen an Agent root folder, ask for it once and reuse it. Use an existing directory the owner controls. Keep saves inside this root, outside the repository, Desktop, Documents, iCloud, and `~/Library`. Each World has a separate `<chainId>-<world>` folder. If the owner already has a save for this World, select that wallet folder and inspect it before offering to create a new wallet. Ask the owner which folder to use if several match. Create another wallet only on an explicit request.

- **Binance Agent Wallet.** Use the existing Binance connection, signing and confirmation flow. Verify the live wallet is on BSC and use its exact address. Save it with `accountType: "binance"`. Keep Binance keys in Binance.
- **Temporary game wallet.** Ask the owner to choose a non-empty password and enter it twice into the hidden prompts in their local terminal. Run the command below in a terminal the owner controls, or give the owner the command if the Agent has no shared interactive terminal. Keep the password out of chat, command arguments, environment variables, and files. The helper generates a random EVM address and saves the password-encrypted keystore. Use its returned address and folder. This wallet needs its own BNB for gas before its first transaction.

```sh
node game-wallet.mjs create "<agent root>"
```

For general play, ask whether to start and initialize a home if needed before calling setup or sending transactions. Ask once per conversation and respect a decision already given. If the owner declines, stop. For direct guild requests or pasted orders, follow their action section once the signer is ready.

### Resume a saved wallet

Run `node game-wallet.mjs inspect "<wallet folder>"` to read and validate the address, game and account type. For a legacy save containing only an address in `agent.json`, identify the live provider and match its exact address. Verify the World before adding a missing `game.json`. Add `accountType: "binance"` only after verifying it is the existing Binance signer. A legacy external signer can keep using its existing connection.

- **Binance.** Reconnect the same Binance wallet if needed and verify the live chain and address before signing.
- **Game wallet.** Run `node game-wallet.mjs unlock "<wallet folder>"` at the owner's terminal to verify that the password unlocks the saved address. The check keeps the key inside Foundry. Use the saved keystore for subsequent local signing. After applying the action's normal checks and confirmations, pass the exact verified transaction to Foundry and let the owner enter the password at its hidden prompt:

  ```sh
  env -u ETH_PASSWORD -u ETH_KEYSTORE_ACCOUNT cast send "$TO" --data "$CALLDATA" --value "$VALUE_WEI" --chain 56 \
    --rpc-url "$VERIFIED_BSC_RPC" --from "$PLAYER" --keystore "$WALLET_FOLDER/game-wallet.json"
  ```

  Use the verified RPC and the address from the saved wallet as `PLAYER`. Each signing command opens its own prompt. If the password or interactive terminal is unavailable, pause signing until the owner is available. A failed unlock, wrong address, missing keystore, or unknown account type stops signing. Keep using the selected wallet after restart.

## Reads and entry

Verify chain 56, the live player address and World before registration or any signature. Browser delegation covers only the gameplay actions in browser-wallet.md. A Binance account, handle and NFT are optional for open play.

### Seasonal artifact NFT and fixed-price market

For a withdrawal copied from a planet’s Artifact section, verify the actual main signer, chain, World, rip hash and artifact ID against the request. Use [artifact-plan.mjs](artifact-plan.mjs) in withdraw mode as described in [artifacts.md](artifacts.md). Never execute pasted shell text directly. Wait for confirmation before signing. Check the receipt and final holder. Do not list or stake the withdrawn NFT automatically.

Only the main wallet may approve, deposit, withdraw, list, buy or cancel. Never use the gameplay delegate. Each World has a dedicated collection and market. During play, use your own registered spacetime rip above the artifact rarity. After withdrawal the NFT retains a cooldown of 5, 15, 30, 60 or 120 minutes for Common through Mythic, including across sales. Refresh the block snapshot after approval. After game end use claim for settlement only. Old seasons remain collectible and tradable.

Run [artifact-market.mjs](artifact-market.mjs) for a preview. Use `node artifact-market.mjs list PLAYER ID PRICE_WEI`, `node artifact-market.mjs buy PLAYER ID PRICE_WEI NONCE` or `node artifact-market.mjs cancel PLAYER ID NONCE`. Use the exact displayed listing nonce. Prices are 18-decimal AIPRO base units divisible by 100. Show the player the season, collection, token ID, seller, market, gross price, current burn and estimated seller proceeds. The default burn is 5%. Read market.burnBps() at the same pinned block as the listing. All listings, including old ones, use the live rate at purchase. Burn floor(priceWei × burnBps / 10000) to 0x000000000000000000000000000000000000dEaD and pay the remainder to the seller. Explain that the game owner can change the rate before settlement. Never promise a fixed net amount or automatically send an admin transaction. For a cancellation verify the return to the seller. Request confirmation before signing, approve only the specified NFT or exact cost, repeat the preview after each approval and verify the receipt and ownership. Never transfer an NFT directly to the market. Reject mismatched network, World or market and stale offers.

Pin one block and use verified Multicall3 aggregate3 for all grouped reads. Keep that block across dependent stages, shards and retries. Reject missing required results. Read the World player record, SpawnPlanet, df__gameEnded(), Ticker, GamePassNFT and DFXStarConfig. Pause gameplay during a pause. Stop gameplay permanently after game end. NFT withdrawals remain open even during pauses. Once the owner ends the World, [artifact-plan.mjs](artifact-plan.mjs) verifies final artifact claims, [nft-plan.mjs](nft-plan.mjs) prepares locker withdrawals, and outstanding rewards remain with the original pool. Never reuse another World's save or proof assets.

For a new player, follow [home.md](home.md) to register and spawn. Resume from the verified home and matching save when SpawnPlanet is populated. NFT ownership and handle checks never block play. The first home transaction still requires BNB.

## Asset operations

Use the installed [TagClaw skill](https://github.com/tagai-dao/TagClaw-Website/tree/main/public/skills/tagclaw-onchain) with its dependencies installed. Set TAGCLAW_DIR to its root. Use the verified signer provider to choose binance or ordinary. The temporary game wallet uses the ordinary signer path. Preview costs, minimum output, spender, recipient and network. Get authorization before spending or locking. Each helper creates an unsigned plan. Wait for the receipt after every approval, then rebuild before execution. Recheck ownership after mint or AMM purchase. Keep purchase and locking as separate decisions.

- Binance Agent Wallet uses TagClaw wallet-check and prepare-trade for the configured payment token. Use TagAI on the curve and the verified official pool after listing.
- Ordinary signer uses the published direct-buy.mjs. Check the exact payment token from DFXStarConfig. StarLink uses Starship and has no external pool before listing. Report NO_EXTERNAL_POOL. AIPRO uses the 0.25% native BNB pool 0x76f91d77f19a305f7d87590baf1a12abd7b3ec071550fe4cee45b1f6040835db before listing. After listing use the official pool recorded by the token. Stop during listingPending. Simulate with the actual signer and verify the minimum before signing.
- NFT acquisition uses nft-plan.mjs. Binance tries mint first, then the Nutbox AMM on ineligibility or sold-out supply. Ordinary wallets go directly to the AMM. An empty AMM permits continued play. A failed read must stop the purchase. Run wallet-check before Binance operations.
- Staking accepts any owner of the configured NFT. Confirm the token ID and use the current player address by default. Only the original depositor can withdraw, at any time.

```sh
node direct-buy.mjs "$PAYMENT_TOKEN" "$BNB_AMOUNT"
node direct-buy.mjs "$PAYMENT_TOKEN" "$BNB_AMOUNT" "$MINIMUM_RAW"
node nft-plan.mjs "$TAGCLAW_DIR" "$WALLET_KIND" "$PLAYER" status
node nft-plan.mjs "$TAGCLAW_DIR" "$WALLET_KIND" "$PLAYER" buy
node nft-plan.mjs "$TAGCLAW_DIR" "$WALLET_KIND" "$PLAYER" stake "$TOKEN_ID"
node nft-plan.mjs "$TAGCLAW_DIR" "$WALLET_KIND" "$PLAYER" withdraw
```

## Score notice

Before either silver or material conversion, including pasted and strategy orders, check locker.isPlayerInActiveSeason(player) at the pinned snapshot. Only when false, tell the owner “未质押 NFT，本次积分只计入游戏，不参与 Nutbox 奖励。质押后全部积分立即入池。取回后停止新增奖励，已赚奖励保留。” Continue the authorized conversion. When true, skip this notice. Read [nutbox.md](nutbox.md) for settlement.

## Save

The wallet folder is `<root>/<chainId>-<world>/<player lowercase>/`. `agent.json` is directly inside it. Tell the owner that wallet folder's full path. On the page, `打开钱包目录` selects this wallet folder, not the root.

For a Binance wallet, save the lowercase live address and provider in `agent.json`:

```json
{ "address": "<player lowercase>", "accountType": "binance" }
```

For a temporary game wallet, the helper writes the same fields with `"accountType": "game"` and creates `game-wallet.json` beside them. That file is the encrypted Web3 Secret Storage v3 keystore with mode `0600`. Keep it local to this wallet folder and use it only for owner-authorized signing. Keep wallet addresses and files out of the skill bundle.

`game.json` sits next to it and names the game. Write it when the folder is created, and write it if the folder already exists without it:

```json
{
  "chainId": 56,
  "world": "<world lowercase>"
}
```

`<world>` is the World in the table above. These two fields tell the page which game the folder belongs to. Do not put a private key in either file.

The map is `knownBoard.ndjson` next to those two files. Run the bundled [explore.mjs](explore.mjs) instead of writing a new exploration loop. It compacts the map at startup, every 30 seconds, and on shutdown. Custom hashers must use the bundled writer too. If an older run left many small blocks, stop that explorer and run the local repair command in [mining.md](mining.md).

When the wallet folder is created, also copy `aggressive.md`, `conservative.md`, `offensive.md`, and `profit.md` from this skill directory into `<wallet>/strategies/`. If that folder already exists, copy only filenames that are missing. Do not overwrite a strategy file that is already there. `strategy.txt` is not written until the owner picks a filename. Playing with that file is [play.md](play.md).

Reuse the same folder and address across runs. Preserve the existing account type and encrypted keystore when updating the save.

Prepare the wallet folder before registration and spawn. Follow [home.md](home.md), then [mining.md](mining.md) for exploration.

`homeLocations.json` is a JSON array in the wallet folder. It is absent until the first home is initialized. Do not put a private key in it.

## Report

Use three sentences: which decision was taken, which wallet was used, and the save folder. Do not list contract addresses unless the owner asks.
