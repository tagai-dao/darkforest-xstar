// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;

import { SeasonProof } from "./SeasonProof.sol";

enum SeasonCircuit {
  Spawn,
  Move,
  Reveal,
  Biomebase
}

/// @dev Each verification key lives in a separate read-only bytecode blob.
contract BlsKeyData {
  constructor(bytes memory key) {
    bytes memory runtime = bytes.concat(hex"00", key);
    assembly ("memory-safe") {
      return(add(runtime, 32), mload(runtime))
    }
  }
}

contract BlsSeasonVerifier {
  address private immutable _spawn;
  address private immutable _move;
  address private immutable _reveal;
  address private immutable _biomebase;

  constructor(bytes[4] memory keys) {
    _spawn = _store(keys[0], 9);
    _move = _store(keys[1], 11);
    _reveal = _store(keys[2], 9);
    _biomebase = _store(keys[3], 7);
  }

  function _store(bytes memory key, uint256 inputs) private returns (address) {
    require(key.length == 1024 + 160 * inputs, "Wrong BLS key layout");
    return address(new BlsKeyData(key));
  }

  function verify(SeasonCircuit circuit, bytes calldata proof, uint256[] calldata signals) external view returns (bool) {
    address key;
    uint256 count;
    if (circuit == SeasonCircuit.Spawn) (key, count) = (_spawn, 9);
    else if (circuit == SeasonCircuit.Move) (key, count) = (_move, 11);
    else if (circuit == SeasonCircuit.Reveal) (key, count) = (_reveal, 9);
    else (key, count) = (_biomebase, 7);

    if (
      proof.length != 512 || signals.length != count ||
      keccak256(proof[:128]) == keccak256(new bytes(128)) ||
      keccak256(proof[128:384]) == keccak256(new bytes(256)) ||
      keccak256(proof[384:]) == keccak256(new bytes(128))
    ) return false;

    bytes memory msm = new bytes(160 * count);
    bytes memory addInput = new bytes(256);
    bytes memory pairing = new bytes(1536);
    assembly ("memory-safe") {
      calldatacopy(add(pairing, 32), proof.offset, 384)
      extcodecopy(key, add(pairing, 416), 1, 384)
      extcodecopy(key, add(pairing, 928), 385, 256)
      calldatacopy(add(pairing, 1184), add(proof.offset, 384), 128)
      extcodecopy(key, add(pairing, 1312), 641, 256)
      extcodecopy(key, add(addInput, 32), 897, 128)
      extcodecopy(key, add(msm, 32), 1025, mul(160, count))
    }
    for (uint256 i; i < count; i++) {
      uint256 scalar = signals[i];
      if (scalar >= SeasonProof.BLS_FIELD) return false;
      assembly ("memory-safe") {
        mstore(add(add(msm, 160), mul(i, 160)), scalar)
      }
    }

    // 7, 9 and 11 bases use the corresponding EIP-2537 MSM discounts.
    uint256 discount = count == 7 ? 738 : count == 9 ? 719 : 705;
    (bool ok, bytes memory weighted) = address(0x0c).staticcall{gas: count * 12 * discount}(msm);
    if (!ok || weighted.length != 128) return false;
    assembly ("memory-safe") {
      mstore(add(addInput, 160), mload(add(weighted, 32)))
      mstore(add(addInput, 192), mload(add(weighted, 64)))
      mstore(add(addInput, 224), mload(add(weighted, 96)))
      mstore(add(addInput, 256), mload(add(weighted, 128)))
    }
    bytes memory vkX;
    (ok, vkX) = address(0x0b).staticcall{gas: 375}(addInput);
    if (!ok || vkX.length != 128) return false;
    assembly ("memory-safe") {
      mstore(add(pairing, 800), mload(add(vkX, 32)))
      mstore(add(pairing, 832), mload(add(vkX, 64)))
      mstore(add(pairing, 864), mload(add(vkX, 96)))
      mstore(add(pairing, 896), mload(add(vkX, 128)))
    }
    bytes memory result;
    (ok, result) = address(0x0f).staticcall{gas: 168100}(pairing);
    return ok && result.length == 32 && abi.decode(result, (uint256)) == 1;
  }
}
