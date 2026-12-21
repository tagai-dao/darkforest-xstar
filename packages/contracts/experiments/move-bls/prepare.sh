#!/usr/bin/env bash
set -euo pipefail
prototype_dir="$(cd "$(dirname "$0")" && pwd)"
work_dir="${1:?Pass an empty scratch directory for the benchmark artifacts}"
mkdir -p "$work_dir"
work_dir="$(cd "$work_dir" && pwd)"
if [[ ! -x "$work_dir/node_modules/.bin/snarkjs" ]]; then
  npm install --prefix "$work_dir" --no-audit --no-fund snarkjs@0.7.6
fi
snarkjs="$work_dir/node_modules/.bin/snarkjs"
cd "$work_dir"
python3 "$prototype_dir/copy-circuit.py" "$work_dir/circuits"
circom "$work_dir/circuits/move/circuit.circom" --prime bls12381 --O2 --r1cs --wasm -o .
# These single-machine contributions are for the benchmark only.
"$snarkjs" powersoftau new bls12381 16 move-benchmark-initial.ptau
"$snarkjs" powersoftau contribute move-benchmark-initial.ptau move-benchmark-contributed.ptau "--entropy=$(openssl rand -hex 64)"
"$snarkjs" powersoftau prepare phase2 move-benchmark-contributed.ptau move-benchmark-prepared.ptau
"$snarkjs" groth16 setup circuit.r1cs move-benchmark-prepared.ptau move-benchmark-initial.zkey
"$snarkjs" zkey contribute move-benchmark-initial.zkey move-BENCHMARK-ONLY.zkey "--entropy=$(openssl rand -hex 64)"
"$snarkjs" zkey export verificationkey move-BENCHMARK-ONLY.zkey move-vk.json
