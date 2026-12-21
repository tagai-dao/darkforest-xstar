// SPDX-License-Identifier: MIT
pragma solidity >=0.8.24;

import "forge-std/Test.sol";
import { BaseTest } from "./BaseTest.t.sol";
import { IWorld } from "../src/codegen/world/IWorld.sol";
import { PlayerWithdrawSilver } from "../src/codegen/index.sol";
import { Planet as PlanetTable } from "../src/codegen/index.sol";
import { PlanetType, SpaceType } from "../src/codegen/common.sol";
import { Planet } from "../src/lib/Planet.sol";
import { Ticker, TickerData } from "../src/codegen/index.sol";
import { Errors } from "../src/interfaces/errors.sol";

import { JunkConfig } from "../src/codegen/tables/JunkConfig.sol";
import { MaterialType } from "../src/codegen/common.sol";

contract WithdrawSilverTest is BaseTest {
  uint256 planetHash = type(uint256).max;

  function setUp() public override {
    super.setUp();

    vm.startPrank(admin);
    // unpause the universe if needed
    if (Ticker.getPaused()) {
      IWorld(worldAddress).df__unpause();
    }

    // init 1 planets
    IWorld(worldAddress).df__createPlanet(
      planetHash,
      user1,
      0,
      9,
      PlanetType.SPACETIME_RIP,
      SpaceType.SPACE,
      800000000,
      800000000,
      0
    );
    vm.stopPrank();
  }

  function _mockSettledCapture() internal {
    vm.prank(admin);
    JunkConfig.setSPACE_JUNK_ENABLED(true);
    Planet memory settled = IWorld(worldAddress).df__readPlanet(planetHash);
    settled.owner = user2;
    settled.junkOwner = user1;
    vm.mockCall(
      worldAddress,
      abi.encodeWithSignature("df__readPlanetWithKillStats(uint256)", planetHash),
      abi.encode(settled)
    );
  }

  function testRegressionSilverChecksSettledJunkOwner() public {
    _mockSettledCapture();
    vm.prank(user2);
    vm.expectRevert(Errors.NotSameOwnerAndJunkOwner.selector);
    IWorld(worldAddress).df__withdrawSilver(planetHash, 300000000);
  }

  function testRegressionMaterialChecksSettledJunkOwner() public {
    _mockSettledCapture();
    vm.prank(user2);
    vm.expectRevert(Errors.NotSameOwnerAndJunkOwner.selector);
    IWorld(worldAddress).df__withdrawMaterial(planetHash, MaterialType(1), 1);
  }

  function testWithdrawSilver() public {
    vm.prank(admin);
    vm.expectRevert(Errors.NotPlanetOwner.selector);
    IWorld(worldAddress).df__withdrawSilver(planetHash, 200000000);
    vm.prank(user1);
    vm.expectRevert(Errors.InsufficientSilverOnPlanet.selector);
    IWorld(worldAddress).df__withdrawSilver(planetHash, 900000000);
    uint256 minimum = (IWorld(worldAddress).df__readPlanet(planetHash).silverCap + 9) / 10;
    vm.prank(user1);
    vm.expectRevert(Errors.WithdrawAmountTooLow.selector);
    IWorld(worldAddress).df__withdrawSilver(planetHash, minimum - 1);
    vm.prank(user1);
    IWorld(worldAddress).df__withdrawSilver(planetHash, 300000000);
    Planet memory planet = IWorld(worldAddress).df__readPlanet(planetHash);
    assertEq(planet.silver, 800000000 - 300000000);
    uint256 playerSilverAmount = PlayerWithdrawSilver.get(user1);
    assertEq(playerSilverAmount, 300000000);
  }
}
