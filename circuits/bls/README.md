# BLS12-381 season proofs

The four gameplay circuits are `init`, `move`, `reveal` and `biomebase`. Biomebase proves artifact discovery and junk registration. Reveal also proves the coordinates used by Pink Bomb. MiMC and Perlin use BLS12-381 Fr in the new World. A natural planet has a hash below `floor(Fr / 16384)`. The client selects the circuit and mining field from the World’s `SeasonProofConfig`. Worlds without this configuration use BN254.

## Build and verify

Use Circom 2.2.3 and snarkjs 0.7.6. From the repository root, with an empty scratch directory:

```sh
export BLS_ASSETS="$(mktemp -d)"
python3 circuits/bls/copy-circuit.py "$BLS_ASSETS/source"
npm install --prefix "$BLS_ASSETS" --no-audit --no-fund snarkjs@0.7.6
for circuit in init move reveal biomebase; do
  mkdir "$BLS_ASSETS/$circuit"
  circom "$BLS_ASSETS/source/$circuit/circuit.circom" \
    --prime bls12381 --O2 --r1cs --wasm -o "$BLS_ASSETS/$circuit"
done
```

Use a verified BLS12-381 Powers of Tau transcript of at least power 16 and run a separate Groth16 phase two ceremony for each circuit. Place the completed files at `$BLS_ASSETS/<circuit>/circuit.zkey`. Verify each completed key against the compiled circuit and transcript before exporting its verification key. `BLS_PTAU` points to the prepared transcript.

```sh
SNARKJS="$BLS_ASSETS/node_modules/.bin/snarkjs"
for circuit in init move reveal biomebase; do
  "$SNARKJS" zkey verify "$BLS_ASSETS/$circuit/circuit.r1cs" \
    "$BLS_PTAU" "$BLS_ASSETS/$circuit/circuit.zkey" || exit 1
  "$SNARKJS" zkey export verificationkey "$BLS_ASSETS/$circuit/circuit.zkey" \
    "$BLS_ASSETS/$circuit/vk.json" || exit 1
done
mkdir -p packages/contracts/.mud/local
node circuits/bls/pack-keys.mjs "$BLS_ASSETS" packages/contracts/.mud/local/bls-keys.json ceremony
```

For a local test, run `snarkjs groth16 setup` and `snarkjs zkey contribute` against each compiled circuit using a local prepared transcript. Export the resulting verification keys as above and pass `local` to `pack-keys.mjs`. Local manifests are accepted only on chain ID 31337.

## New World and matching client assets

Set `DF_BLS_VERIFIER_KEYS=.mud/local/bls-keys.json` when initializing a fresh World. Use `DF_AIPRO=true` for the AIPRO community and set `round.number = 1` in `df.config.toml` for the first season on a new World and collection. Keep `.universe.a_sparsity` at `16384`, and leave proof bypass and test planets disabled. Use a chain with EIP-2537. Serve the matching artifacts from the client’s public directory before building the client for that World.

```sh
node circuits/bls/stage-client.mjs "$BLS_ASSETS" packages/client/public/zk/bls12-381
```

The staging script creates a fresh directory and splits the move key at 16 MiB to fit the Pages asset limit. The browser and agent concatenate parts 0 and 1. Run the client build after updating worlds.json and DF_GAME_ORIGIN. Publish only ceremony assets to the production site.

## Local end-to-end test

Initialize a local World on a Prague Anvil using the local manifest, the default map settings and the first Anvil account. Copy the four map parameters printed by PostDeploy into a local scenario JSON. Include planetHashKey, spaceTypeKey, biomeBaseKey, perlinLengthScale and two objects home and target with integer x and y. Choose a legal level-zero home in zone 4 and a nearby reachable planet found by the BLS explorer. The checked-in e2e-locations.json is a fixed miner regression vector only. Generate real proofs for the deployed map from the repository root.

```sh
node circuits/bls/prove-e2e.mjs "$BLS_ASSETS" packages/contracts/.mud/local/bls-test-proofs.json "$SCENARIO_JSON"
cd packages/contracts
FOUNDRY_HARDFORK=prague WORLD_ADDRESS="$LOCAL_WORLD" \
  DF_BLS_TEST_PROOFS=.mud/local/bls-test-proofs.json \
  forge test --fork-url "$LOCAL_RPC" --match-contract BlsSeasonE2E \
  --use 0.8.30 --evm-version prague --via-ir
```

The hardfork setting enables the actual BLS precompiles in Forge’s fork executor. The tests require chain ID 31337 and cover registration and spawning without a Game Pass, movement, rejection of modified proof inputs, coordinate reveal, junk registration, artifact discovery, and Pink Bomb charge, activation and destruction.
