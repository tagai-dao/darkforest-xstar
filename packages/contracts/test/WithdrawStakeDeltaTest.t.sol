// SPDX-License-Identifier: MIT
pragma solidity >=0.8.24;

import { IBaseWorld } from "@latticexyz/world/src/codegen/interfaces/IBaseWorld.sol";

import { BaseTest } from "./BaseTest.t.sol";
import { IWorld } from "../src/codegen/world/IWorld.sol";
import { EntryFee } from "codegen/tables/EntryFee.sol";
import { WithdrawMaterialSystem } from "../src/systems/WithdrawMaterialSystem.sol";
import { PlayerScore } from "codegen/tables/PlayerScore.sol";
import { PlanetType, SpaceType, MaterialType } from "../src/codegen/common.sol";
import { DFXStarConfig } from "../src/codegen/tables/DFXStarConfig.sol";
import { Ticker } from "../src/codegen/tables/Ticker.sol";
import { Errors } from "../src/interfaces/errors.sol";
import { StakeScoreSystem } from "../src/systems/StakeScoreSystem.sol";
import { DFXStarStakingLib } from "../src/lib/DFXStarStakingLib.sol";
import { MockDFXStarScoreStaking } from "./mocks/MockDFXStarScoreStaking.sol";

/// @notice Ensures withdraw passes score delta (not cumulative) to depositFromGame.
contract WithdrawStakeDeltaTest is BaseTest {
  uint256 planetHash = type(uint256).max;
  MockDFXStarScoreStaking pool;

  function setUp() public override {
    super.setUp();
    pool = new MockDFXStarScoreStaking(worldAddress);

    vm.startPrank(admin);
    if (Ticker.getPaused()) {
      IWorld(worldAddress).df__unpause();
    }
    DFXStarConfig.set(address(pool), address(0), address(0), address(0), address(0), 5000);
    IWorld(worldAddress).df__createPlanet(
      planetHash,
      user1,
      0,
      9,
      PlanetType.SPACETIME_RIP,
      SpaceType.SPACE,
      800_000_000,
      800_000_000,
      0
    );
    vm.stopPrank();
  }

  function _batchStock() private returns (uint256[11] memory amounts) {
    vm.startPrank(admin);
    IWorld(worldAddress).df__addMaterial(planetHash, MaterialType(1), 300_000_000);
    IWorld(worldAddress).df__addMaterial(planetHash, MaterialType(11), 300_000_000);
    vm.stopPrank();
    amounts[0] = 300_000_000;
    amounts[10] = 300_000_000;
  }

  function testBatchOneFeeAndOneDeposit() public {
    uint256[11] memory amounts = _batchStock();
    vm.prank(admin);
    EntryFee.setFee(1 ether);
    vm.deal(user1, 2 ether);
    uint256 expected = 300_000_000 * (1 + 105 + 600);
    bytes memory callData = abi.encodeCall(IWorld(worldAddress).df__withdrawResources, (planetHash, 300_000_000, amounts));
    vm.prank(user1);
    (bool unpaid,) = worldAddress.call(callData);
    assertFalse(unpaid);
    vm.expectCall(address(pool), abi.encodeWithSignature("depositFromGame(address,uint256)", user1, expected), 1);
    vm.prank(user1);
    (bool ok,) = worldAddress.call{value: 1 ether}(callData);
    assertTrue(ok);
    assertEq(PlayerScore.get(user1), expected);
    assertEq(user1.balance, 1 ether);
  }

  function testTenPercentPerResource() public {
    IWorld game = IWorld(worldAddress);
    _batchStock();
    uint256 minimum = (game.df__readPlanet(planetHash).silverCap + 9) / 10;
    uint256[11] memory amounts;
    amounts[0] = minimum;
    vm.startPrank(user1);
    vm.expectRevert(Errors.WithdrawAmountTooLow.selector);
    game.df__withdrawMaterial(planetHash, MaterialType(1), minimum - 1);
    vm.expectRevert(Errors.WithdrawAmountTooLow.selector);
    game.df__withdrawResources(planetHash, minimum - 1, amounts);
    amounts[10] = minimum - 1;
    vm.expectRevert(Errors.WithdrawAmountTooLow.selector);
    game.df__withdrawResources(planetHash, minimum, amounts);
    assertEq(PlayerScore.get(user1), 0);
    amounts[10] = minimum;
    game.df__withdrawResources(planetHash, minimum, amounts);
    assertEq(PlayerScore.get(user1), minimum * (1 + 105 + 600));
    game.df__withdrawSilver(planetHash, minimum);
    game.df__withdrawMaterial(planetHash, MaterialType(1), minimum);
    assertEq(PlayerScore.get(user1), minimum * (2 + 210 + 600));
    vm.stopPrank();
  }

  function testBatchRollbackAndFloor() public {
    uint256[11] memory amounts = _batchStock();
    amounts[10] = 1;
    vm.startPrank(user1);
    vm.expectRevert(Errors.WithdrawAmountTooLow.selector);
    IWorld(worldAddress).df__withdrawResources(planetHash, 300_000_000, amounts);
    assertEq(PlayerScore.get(user1), 0);
    amounts[10] = 300_000_001;
    vm.expectRevert(Errors.InsufficientMaterialOnPlanet.selector);
    IWorld(worldAddress).df__withdrawResources(planetHash, 300_000_000, amounts);
    amounts[10] = 300_000_000;
    IWorld(worldAddress).df__withdrawResources(planetHash, 300_000_000, amounts);
    vm.expectRevert(Errors.InsufficientMaterialOnPlanet.selector);
    IWorld(worldAddress).df__withdrawResources(planetHash, 0, amounts);
    vm.stopPrank();
  }

  function testBatchLateStakeAndSilverOnly() public {
    uint256[11] memory amounts = _batchStock();
    hasStake = false;
    vm.prank(user1);
    IWorld(worldAddress).df__withdrawResources(planetHash, 0, amounts);
    assertEq(pool.totalStaked(), 0);
    hasStake = true;
    uint256[11] memory empty;
    vm.startPrank(user1);
    vm.expectRevert(WithdrawMaterialSystem.EmptyWithdrawal.selector);
    IWorld(worldAddress).df__withdrawResources(planetHash, 0, empty);
    IWorld(worldAddress).df__withdrawResources(planetHash, 300_000_000, empty);
    assertEq(pool.lastDepositAmount(), 300_000_000 * 706);
    IWorld(worldAddress).df__withdrawSilver(planetHash, 300_000_000);
    assertEq(pool.lastDepositAmount(), 300_000_000);
    vm.stopPrank();
  }

  function testWithdrawSilver_stakesDelta() public {
    uint256 withdrawAmount = 300_000_000;
    vm.prank(user1);
    IWorld(worldAddress).df__withdrawSilver(planetHash, withdrawAmount);

    assertEq(pool.lastDepositSender(), worldAddress);
    assertEq(pool.lastDepositUser(), user1);
    assertEq(pool.lastDepositAmount(), withdrawAmount);
    assertEq(pool.totalStaked(), withdrawAmount);
  }

  function testMaterialScoreCatchesUpOnSilver() public {
    hasStake = false;
    vm.prank(admin);
    IWorld(worldAddress).df__addMaterial(planetHash, MaterialType(1), 300_000_000);
    vm.prank(user1);
    IWorld(worldAddress).df__withdrawMaterial(planetHash, MaterialType(1), 300_000_000);
    assertEq(pool.totalStaked(), 0);
    uint256 earned = PlayerScore.get(user1);
    assertGt(earned, 0);
    hasStake = true;
    vm.prank(user1);
    IWorld(worldAddress).df__withdrawSilver(planetHash, 300_000_000);
    assertEq(pool.totalStaked(), earned + 300_000_000);
  }

  function testFuzzLateStakeCatchesUpExactlyOnce(uint32 amountA, uint32 amountB) public {
    uint256 first = bound(amountA, 250_000_000, 275_000_000);
    uint256 second = bound(amountB, 250_000_000, 275_000_000);
    hasStake = false;
    vm.prank(user1);
    IWorld(worldAddress).df__withdrawSilver(planetHash, first);
    assertEq(pool.totalStaked(), 0);
    hasStake = true;
    vm.prank(user1);
    IWorld(worldAddress).df__withdrawSilver(planetHash, second);
    assertEq(pool.getUserStakedAmount(user1), first + second);
    vm.prank(user1);
    IWorld(worldAddress).df__withdrawSilver(planetHash, 250_000_000);
    assertEq(pool.getUserStakedAmount(user1), first + second + 250_000_000);
  }

  function testCatchUpOnlyOnce() public {
    hasStake = false;
    vm.startPrank(user1);
    IWorld(worldAddress).df__withdrawSilver(planetHash, 250_000_000);
    assertEq(pool.totalStaked(), 0);
    hasStake = true;
    IWorld(worldAddress).df__withdrawSilver(planetHash, 250_000_000);
    assertEq(pool.lastDepositAmount(), 500_000_000);
    IWorld(worldAddress).df__withdrawSilver(planetHash, 250_000_000);
    assertEq(pool.lastDepositAmount(), 250_000_000);
    assertEq(pool.totalStaked(), 750_000_000);
    vm.stopPrank();
  }

  function testStake_rejectsPlayer() public {
    vm.prank(user1);
    vm.expectRevert(Errors.NotScoreStakeCaller.selector);
    IBaseWorld(worldAddress).call(
      DFXStarStakingLib.stakeScoreSystemId(),
      abi.encodeCall(StakeScoreSystem.stake, (user1, 1))
    );
  }
}
