# Groth16 BLS12-381 move prototype

The benchmark builds a separate copy of the current move circuit over BLS12-381 Fr. Its Perlin hash truncation uses canonical 255-bit decompositions and its sign checks compare against half of Fr. The live circuit, client, and deployment configuration are outside the experiment. The generated parameters come from a single machine and are only for local benchmarking.

## Benchmark on 2026-12-07

Circom 2.2.3 compiled 37,938 constraints with 11 public signals. The browser fixture ran on an Apple M4 with 32 GiB RAM and headless Chrome 158. Each mode generated five proofs after loading the 389,238-byte WASM and 31,629,748-byte proving key. Timing includes witness calculation and proof generation and excludes asset fetching. Memory is sampled renderer RSS across the isolated browser session, including WASM. The peak above idle subtracts the renderer baseline measured immediately before starting.

| Prover mode | Median | Range | Peak RSS | Peak above idle |
| --- | ---: | ---: | ---: | ---: |
| Default parallel (10 logical CPUs available) | 1.80 s | 1.74–1.94 s | 1,825 MiB | 1,551 MiB |
| Single thread | 8.01 s | 8.00–8.24 s | 579 MiB | 340 MiB |

| Measurement | Gas |
| --- | ---: |
| Local standalone verifier transaction, confirmed true in trace | 311,331 |
| Local verifier frame inside the move | 301,099 |
| Local verifier frame including World routing | 319,717 |
| Local full move receipt | 1,863,316 |
| BSC standalone verifier estimate, confirmed true at the estimated limit | 314,969 |
| BSC full move estimate with the local prestate | 1,915,558 |

The BSC simulations ran at block 137,887,271. The EIP-2537 calls used 93,060 gas for G1 MSM, 375 for G1 addition, and 168,100 for the pairing. The move carried a 512-byte proof in 1,092 bytes of calldata. The local receipt included a real fleet record. Positive and negative coordinate witnesses passed constraint checks, a 49-unit distance bound rejected the 50-unit move, and changing the public distance on a valid proof returned false.

## Reproduce

1. From the repository root, run `bash packages/contracts/experiments/move-bls/prepare.sh /tmp/df-bls-move-bench`. This uses Circom 2.2.3 and installs snarkjs 0.7.6 into the scratch directory. Preparing the Power-of-Tau transcript takes several minutes.
2. Run `python3 packages/contracts/experiments/move-bls/serve.py /tmp/df-bls-move-bench`. Open `http://127.0.0.1:26832/` in a fresh Chrome profile. Before clicking **Run benchmark**, start `sample-rss.py PROFILE /tmp/df-bls-move-bench/browser-result.json` in another terminal. The browser saves five timings and one proof. Use a fresh Chrome profile and append `#singleThread=1` for the single-thread run. The Gas benchmark verifies the saved proof independently. The sampler reports aggregate renderer RSS including WebAssembly allocation.
3. Start Anvil locally with `anvil --port 26831 --chain-id 31337 --hardfork prague --block-base-fee-per-gas 0`. Deploy the normal MUD World to that RPC with its public Anvil test account and `--saveDeployment false`. In this repository, the PostDeploy script initializes the game tables, local token, NFT, and Game Pass locker.
4. Run `bash packages/contracts/experiments/move-bls/local-setup.sh /tmp/df-bls-move-bench LOCAL_WORLD`. It generates the verifier constants and an isolated copy of MoveSystem, registers the replacement on the local World, creates two level-1 planets and stakes a Game Pass for the second Anvil wallet. Use the verifier address printed by the script.
5. Run `node packages/contracts/experiments/move-bls/gas.cjs /tmp/df-bls-move-bench/browser-result.json LOCAL_WORLD LOCAL_VERIFIER`. It checks the proof and modified public distance in one pinned Multicall, sends a verifier-only transaction and a real movement, checks the fleet record, and reads the verifier frame from the execution trace.
6. Optionally run `node packages/contracts/experiments/move-bls/bsc-check.cjs /tmp/df-bls-move-bench/verify-call.json`. It simulates the verifier and then the entire move on BSC with temporary state overrides. The complete move uses the prestate traced from the local transaction. This RPC call requires a node that supports state overrides.

The full move case covers two already registered planets owned by the local player, a staked NFT, 100,000 population, 1,000 silver, no material or artifact, and a BNB fee sent to an existing account. First-time planet registration and arrival combat are separate gas cases. A future deployment also needs the frontend map generator and natural planet rarity to use the new field consistently, a migration of the other proof circuits, and production parameters from a documented multi-party ceremony.
