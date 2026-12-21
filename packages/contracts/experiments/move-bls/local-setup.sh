#!/usr/bin/env bash
set -euo pipefail
prototype_dir="$(cd "$(dirname "$0")" && pwd)"
artifacts="$(cd "${1:?Pass the benchmark artifacts directory}" && pwd)"
world="${2:?Pass the local World address}"
port="${3:-26831}"
cd "$prototype_dir/../.."
test "$(cast chain-id --rpc-url "ws://127.0.0.1:$port")" = 31337
node "$prototype_dir/generate.mjs" "$artifacts/move-vk.json"
# The public Anvil first account funds and configures the local fixture.
anvil_admin=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
"$artifacts/node_modules/.bin/snarkjs" wtns calculate \
  "$artifacts/circuit_js/circuit.wasm" "$prototype_dir/input.json" "$artifacts/move.wtns"
"$artifacts/node_modules/.bin/snarkjs" wtns export json "$artifacts/move.wtns" "$artifacts/witness.json"
read -r source target perlin < <(node -e 'console.log(require(process.argv[1]).slice(1, 4).join(" "))' "$artifacts/witness.json")
forge script experiments/move-bls/Setup.s.sol:Setup --rpc-url "ws://127.0.0.1:$port" \
  --private-key "$anvil_admin" --broadcast --slow \
  --sig 'run(address,uint256,uint256,uint8)' "$world" "$source" "$target" "$perlin"
