// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;

import { SeasonProofConfig } from "codegen/tables/SeasonProofConfig.sol";

library SeasonProof {
  uint256 internal constant BN254_FIELD = 21888242871839275222246405745257275088548364400416034343698204186575808495617;
  uint256 internal constant BLS_FIELD = 52435875175126190479447740508185965837690552500527637822603658699938581184513;

  function field() internal view returns (uint256) {
    return SeasonProofConfig.get() == address(0) ? BN254_FIELD : BLS_FIELD;
  }

  function coordinate(uint256 value) internal view returns (int256) {
    uint256 modulus = field();
    require(value < modulus, "Coordinate outside field");
    return value > modulus / 2 ? -int256(modulus - value) : int256(value);
  }
}
