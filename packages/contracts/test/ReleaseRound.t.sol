// SPDX-License-Identifier: MIT
pragma solidity >=0.8.24;

import { Test } from "forge-std/Test.sol";
import { stdToml } from "forge-std/StdToml.sol";
import { checkedRoundNumber } from "../script/PostDeploy.s.sol";

contract ReleaseRoundTest is Test {
  using stdToml for string;

  function roundNumber(uint256 number) external pure returns (uint8) {
    return checkedRoundNumber(number);
  }

  function testFirstReleaseIsANewRoundWithVerification() public view {
    string memory config = vm.readFile("df.config.toml");
    assertEq(checkedRoundNumber(config.readUint(".round.number")), 1);
    assertEq(config.readAddress(".artifact_nft.address"), address(0));
    assertTrue(config.readBool(".artifact_nft.set_current_round"));
    assertFalse(config.readBool(".temp.b_skip_proof_check"));
    assertFalse(config.readBool(".test.set_planets"));
  }

  function testRoundFitsArtifactPrefix() public {
    assertEq(checkedRoundNumber(1), 1);
    assertEq(checkedRoundNumber(255), 255);
    vm.expectRevert("Invalid round number");
    this.roundNumber(0);
    vm.expectRevert("Invalid round number");
    this.roundNumber(256);
  }
}
