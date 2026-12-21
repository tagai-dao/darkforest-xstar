# Home planet

A home exists when SpawnPlanet for this wallet is nonzero and the save contains the matching planet hash.

If SpawnPlanet is zero, search for a home with this wallet. No NFT or Binance handle is required.

Do this before [mining.md](mining.md). Do not mine from `0, 0`. The center of the map is inside the inner circle, and a home there is rejected.

## Read the chain

Use the world `0xfaD1cDDAD97113e4c0335FF5A815955c21b2ddca` and Multicall3 `0xcA11bde05977b3631167028862bE2a173976CA11` from `SKILL.md`. Read these four tables and the round status in one `aggregate3` at a fixed block. Verify the chain and the Multicall3 runtime hash first. Do not send a separate `eth_call` for each table. `allowFailure` is false. Do not send BNB to Multicall3.

| Table       | Id                                                                   |
| ----------- | -------------------------------------------------------------------- |
| SpawnPlanet | `0x74626466000000000000000000000000537061776e506c616e65740000000000` |
| Player      | `0x74626466000000000000000000000000506c6179657200000000000000000000` |
| Ticker | `0x746264660000000000000000000000005469636b657200000000000000000000` |
| InnerCircle | `0x74626466000000000000000000000000496e6e6572436972636c650000000000` |

`<key>` is the player address padded on the left to 32 bytes. `cast to-bytes32` pads on the right and is the wrong key. Use:

```bash
cast abi-encode "x(address)" <player>
```

```bash
RPC=https://bsc.publicnode.com
MULTI=0xcA11bde05977b3631167028862bE2a173976CA11
WORLD=0xfaD1cDDAD97113e4c0335FF5A815955c21b2ddca
BLOCK=$(cast block-number --rpc-url "$RPC")
KEY=$(cast abi-encode "x(address)" "$PLAYER")
TICKER=$(cast calldata "getRecord(bytes32,bytes32[])" 0x746264660000000000000000000000005469636b657200000000000000000000 "[]")
ENDED=$(cast calldata "df__gameEnded()")
SPAWN=$(cast calldata "getRecord(bytes32,bytes32[])" 0x74626466000000000000000000000000537061776e506c616e65740000000000 "[$KEY]")
PLAYER_REC=$(cast calldata "getRecord(bytes32,bytes32[])" 0x74626466000000000000000000000000506c6179657200000000000000000000 "[$KEY]")
CIRCLE=$(cast calldata "getRecord(bytes32,bytes32[])" 0x74626466000000000000000000000000496e6e6572436972636c650000000000 "[]")

cast call $MULTI \
  "aggregate3((address,bool,bytes)[])((bool,bytes)[])" \
  "[($WORLD,false,$SPAWN),($WORLD,false,$PLAYER_REC),($WORLD,false,$CIRCLE),($WORLD,false,$TICKER),($WORLD,false,$ENDED)]" \
  --rpc-url "$RPC" --block "$BLOCK"
```

The first four responses are SpawnPlanet, Player, InnerCircle and Ticker. Decode each getRecord result into static bytes, the length word and dynamic bytes. Decode the fifth response as a bool. Check all success flags. On a missing selector or an incomplete snapshot, stop and report the mismatch.

- Ticker packs tickNumber, tickRate and timestamp as three uint64 values, followed by a one-byte paused flag. If the round has ended, use only settlement actions for this World. If paused, wait for the owner to open or resume before registering, spawning or sending gameplay orders. The open release allows up to the uint32 player index limit.

- SpawnPlanet static data is one `uint256`. Zero means this wallet has no home. Any other value is the home planet hash. Do not call `initializePlayer` again.
- Player static data is the burner address (20 bytes), then the player index (`uint32`), then `createdAt` (`uint64`), all big-endian and packed from the left. An empty record, or an index of zero, means the wallet is not registered. Spawn reverts until it is registered.
- InnerCircle static data is three `uint64` values: `radius`, `radiusx1000`, `speed`. The first value is the live inner radius. It starts at `75000`.

## What counts as a home

The contract, not the map center, decides. A coordinate is a legal home only when every line below is true.

- It is a planet: its MiMC hash, key `roundMap.planetHashKey`, is below `planetField(roundMap.bls).divide(16384)`.
- Let `distanceSquare` be `x * x + y * y`. It is at least `75000 * 75000`, and at least `innerRadius * innerRadius`. It is below `87500 * 87500`. A distance of `87500` or more is outside the spawn ring. The world still extends to `100000`, but that outer band is not a home.
- Zone comes from the borders `[37500, 50000, 62500, 75000, 87500]`. Walk them in order and take the first border whose square is strictly greater than `distanceSquare`. If none matches, the zone is `5`. Zone `4` is the band from `75000` up to, but not including, `87500`. Only zone `4` is a home.
- Space Perlin uses key `roundMap.spaceTypeKey`, scale `roundMap.perlinLengthScale`, neither axis mirrored, `floor` true. Spawn Perlin must be at least `1` and below `31`. Zone `4` is always nebula. Zone `5` is not a home, even when its Perlin is below `14`. Any other zone is not a home, even when the inner circle has shrunk.
- Level is the lowest 24 bits of the planet hash. The level thresholds are `[100, 500, 4000, 8000, 30000, 65520, 262128, 1048561, 4194292]`. When the 24-bit value is below one of them, the level is not zero. A home needs that value to be at least `4194292`, so the level stays `0`. Zone `4` and zone `5` add no level bonus.
- A level-0 nebula planet is type planet. The type byte does not need a separate test.

Start inside the legal home ring: distance at least the live inner radius, which starts at `75000`, and below `87500`, and only zone `4`. Do not start on the positive x-axis, and do not reuse a center near `(80000, 0)`. Draw a new point for every attempt. Take an angle uniformly from the whole circle, and a radius whose square is uniform between the inner edge and `87500 * 87500`, so the area of the ring is covered evenly. The center is `(round(r·cos θ), round(r·sin θ))`. It may lie on the left, the right, the top, or the bottom. Spiral from that center, and drop any coordinate whose distance is below the inner edge or at least `87500`. Generate a bounded set of legal candidates, then read their `PlanetOwner` records through verified Multicall3 `aggregate3` at one fixed block. Keep the result in candidate order and reject the whole batch if a required subcall fails. Select the first unowned candidate. Ownership is this read. Do not skip a coordinate because another wallet once owned a neighbor. If the current batch has no unowned candidate, discard that center and draw a new angle and radius. Do not keep walking the same spiral.

Do not send a loop of individual `eth_call`, a JSON-RPC batch, or `Promise.all` of contract reads for ownership. If the node limits the batch, split it into smaller Multicall3 calls pinned to the same block. Prove only after ownership has been checked. Stop active workers immediately when the owner says stop; clean up temporary scripts and do not submit a spawn transaction.

## Create the home, then ask about 探索

Finding the coordinate does not spend tokens. Once one unowned legal coordinate is known, generate its proof and create the home. A wallet that already has a player record keeps that name. Do not register it again. The burner is the same wallet. Do not create or store a second key.

For a new registration use the requested player name or default to pilot followed by the first eight hex digits of the player address. If already taken, ask for a different name.

If the BNB balance cannot pay for the register and spawn transactions, stop and tell the owner. Do not search further and do not write the home files.

Sign with the current wallet. A legacy transaction is fine. Wait for each receipt. Call the world. Staking is the locker call in [SKILL.md](SKILL.md), not a world call.

1. If the player index is zero, call df__registerPlayer(string,address) with the selected name and the player address.
2. Prove the candidate with the example below. The world requires this proof.
3. For BLS call `df__spawnPlayerBls(proofBytes, publicSignals)`. For BN254 call `df__initializePlayer(uint256[2],uint256[2][2],uint256[2],uint256[9])` with the `a`, `b`, `c`, and nine public signals printed by the example.

If spawn reverts because that planet is already owned, or because it is not a legal home, discard that center, draw a new point, and search again. Do not continue the old spiral and do not retry the same coordinate. If it reverts because this wallet already spawned, stop.

After the spawn receipt succeeds, write the wallet folder's `homeLocations.json`. The hash is 64 lowercase hex characters and has no `0x` prefix. `perlin` is the space Perlin. `biomebase` uses key `roundMap.biomeBaseKey` and `floor` true. The numbers below only show the file shape. Write the coordinate that just spawned.

```json
[
  {
    "coords": { "x": -51000, "y": 64000 },
    "hash": "<64 hex characters>",
    "perlin": 12,
    "biomebase": 9
  }
]
```

Keep every side-16 square whose 256 coordinates were hashed. The square that contains the chosen home is one of them: finish that square, and list every planet in it, not only the home. A square left unfinished, or skipped because its nearest corner is outside the search band, is not a mined chunk.

After a successful spawn receipt, save each fully explored square with `openBoardWriter(walletFolder)` from [board-writer.mjs](board-writer.mjs) and await `writer.close()`, then write `homeLocations.json`. Read `SpawnPlanet` again. The home is ready only when that value is not zero, `homeLocations.json` exists, and the home chunk is in the log.

The reply that reports those coordinates also asks what to do next. Include the page address, the wallet folder, and the `打开钱包目录` button. Ask whether to start 探索 from that home, with the choices in [mining.md](mining.md), and which strategy file starts play: `aggressive.md`, `conservative.md`, `offensive.md`, or `profit.md`. The sentence the owner reads uses 探索. Do not say 挖矿 or mining in it. One question, then wait. Do not start the first ring or write `strategy.txt` before they answer. A yes to 探索 uses the defaults in [mining.md](mining.md) for any choice they left out. The strategy name they give is the one line in `strategy.txt`. After both answers are in that reply, run the procedure in [mining.md](mining.md), then play from [play.md](play.md). Do not end the turn with only "the home is created."

## Implementation notes

Import { roundMap } from this release’s round-map.mjs. Set bls: roundMap.bls on both Perlin option objects. Use modPBigInt(coordinate, roundMap.bls). For BLS use [the BLS spawn instructions](SKILL.md#proof-system) with init assets. Use a temporary TypeScript script from `packages/client` to iterate `SpiralPattern` around the selected center. Use `mimcHash(roundMap.planetHashKey, roundMap.bls)` and `perlin` from `src/Shared/hashing`, and apply the legal-home checks above. Bound each search pass to a small number of candidates or chunks and print progress; avoid an unbounded worker pool. Delete the temporary script after the search stops. Keep private keys out of the script.

For ownership, encode `getRecord(bytes32,bytes32[])` for the `PlanetOwner` table (`0x74626466000000000000000000000000506c616e65744f776e65720000000000`) with each candidate hash as its sole key. Call verified Multicall3 `aggregate3((address target,bool allowFailure,bytes callData)[])` at `0xcA11bde05977b3631167028862bE2a173976CA11`, with every target set to the World, `allowFailure=false`, and the same `blockNumber` for all shards. Decode each `getRecord` result as `(bytes staticData,bytes32 encodedLengths,bytes dynamicData)`. The owner is the first 20 bytes of `staticData`; an empty record is the zero address. Check the Multicall3 code and chain ID before using it.

Once an unowned candidate is selected, use the selected proof system. For BN254 generate the `init` Groth16 proof with `src/Shared/snarks/init.wasm`, `init.zkey`, and `public/snarkjs.min.js`. Supply `x`, `y`, `r=floor(hypot(x,y))+1`, `PLANETHASH_KEY=roundMap.planetHashKey`, `SPACETYPE_KEY=roundMap.spaceTypeKey`, `SCALE=roundMap.perlinLengthScale`, `xMirror=0`, `yMirror=0`, and `targetDistFromOriginSquare=x*x+y*y` as decimal strings. Normalize negative coordinates with `modPBigInt`. When loading the bundled browser prover in Node's `vm` context, expose the host `Uint8Array` and apply the compatibility replacement below; otherwise `fullProve` can fail with `Invalid FastFile type: undefined`.

```ts
context.Uint8Array = Uint8Array;
vm.runInContext(
  readFileSync("public/snarkjs.min.js", "utf8").replace(
    "async function De(t, e) {",
    "async function De(t, e) { t = true;",
  ),
  context,
);
```

For BN254 reverse the two inner `pi_b` pairs. For BLS use the original limb order and 512-byte encoding. Simulate the selected spawn call from this wallet before signing; submit only when simulation succeeds. Wait for a successful receipt, then record its chain block timestamp as `time` and transaction hash as `tx`. Never log an unsubmitted proof or a failed transaction as an action. Save the home and finished map chunks only after that receipt.
