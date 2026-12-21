// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;

import { BaseSystem } from "systems/internal/BaseSystem.sol";
import { MoveInput } from "libraries/VerificationInput.sol";
import { MoveBlsKey } from "./generated/MoveBlsKey.sol";

/// @dev Local prototype. The generated key is tied to a single-machine benchmark setup.
contract VerifyMoveBls is BaseSystem {
  uint256 private constant SCALAR_MODULUS = 0x73eda753299d7d483339d80809a1d80553bda402fffe5bfeffffffff00000001;

  function verifyMoveProofBls(bytes calldata proof, MoveInput memory input) external view returns (bool) {
    input.validate();
    return verifyCore(proof, input.flatten());
  }

  /// @param proof Uncompressed EIP-2537 encoding of A (128 bytes), B (256), and C (128).
  function verifyCore(bytes calldata proof, uint256[] memory signals) public view returns (bool) {
    if (
      proof.length != 512 || signals.length != 11 ||
      keccak256(proof[:128]) == keccak256(new bytes(128)) ||
      keccak256(proof[128:384]) == keccak256(new bytes(256)) ||
      keccak256(proof[384:]) == keccak256(new bytes(128))
    ) return false;

    bytes memory msm = MoveBlsKey.IC_MSM;
    for (uint256 i; i < 11; i++) {
      uint256 scalar = signals[i];
      if (scalar >= SCALAR_MODULUS) return false;
      assembly ("memory-safe") {
        mstore(add(add(msm, 160), mul(i, 160)), scalar)
      }
    }

    (bool ok, bytes memory weightedInputs) = address(0x0c).staticcall{gas: 93060}(msm);
    if (!ok || weightedInputs.length != 128) return false;
    bytes memory vkX;
    (ok, vkX) = address(0x0b).staticcall{gas: 375}(bytes.concat(MoveBlsKey.IC0, weightedInputs));
    if (!ok || vkX.length != 128) return false;

    // e(A, B) × e(α, −β) × e(vkX, −γ) × e(C, −δ) == 1.
    bytes memory result;
    (ok, result) = address(0x0f).staticcall{gas: 168100}(
      bytes.concat(proof[:384], MoveBlsKey.ALPHA_NEG_BETA, vkX, MoveBlsKey.NEG_GAMMA, proof[384:], MoveBlsKey.NEG_DELTA)
    );
    return ok && result.length == 32 && abi.decode(result, (uint256)) == 1;
  }
}
