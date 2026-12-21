// SPDX-License-Identifier: MIT
pragma solidity >=0.8.24;

import "forge-std/Test.sol";
import { ResourceId, WorldResourceIdLib } from "@latticexyz/world/src/WorldResourceId.sol";
import { IWorld } from "../src/codegen/world/IWorld.sol";
import { Ticker, TickerData, InnerCircle, InnerCircleData } from "../src/codegen/index.sol";
import { BaseTest } from "./BaseTest.t.sol";

contract TickTest is BaseTest {
  function testTick() public {
    uint256 timestamp = block.timestamp;
    vm.warp(timestamp + 1000);
    vm.startPrank(admin);
    uint64 rate = 10;
    Ticker.setTickRate(rate);
    IWorld(worldAddress).df__unpause();
    TickerData memory ticker = Ticker.get();
    assertEq(ticker.paused, false);
    assertEq(ticker.timestamp, timestamp + 1000);
    assertEq(ticker.tickNumber, 0);
    assertEq(ticker.tickRate, rate);

    vm.warp(timestamp + 1100);
    IWorld(worldAddress).df__tick();
    ticker = Ticker.get();
    assertEq(ticker.timestamp, timestamp + 1100);
    assertEq(ticker.tickNumber, 100 * rate);

    vm.expectRevert(bytes4(keccak256("NotPaused()")));
    IWorld(worldAddress).df__unpause();
    assertEq(Ticker.getTimestamp(), timestamp + 1100);
  }

  function testInnerCircle() public {
    uint256 timestamp = block.timestamp;
    vm.warp(timestamp + 1000);
    vm.startPrank(admin);
    uint64 rate = 3;
    Ticker.setTickRate(rate);
    IWorld(worldAddress).df__unpause();
    uint64 radius = 5000;
    uint64 speed = 2;
    InnerCircle.set(radius, radius * 1000, speed);

    vm.warp(timestamp + 2000);
    IWorld(worldAddress).df__tick();
    InnerCircleData memory innerCircle = InnerCircle.get();
    assertEq(innerCircle.radius, radius - speed * rate);

    vm.warp(timestamp + 3000);
    IWorld(worldAddress).df__tick();
    innerCircle = InnerCircle.get();
    assertEq(innerCircle.radius, radius - speed * 2 * rate);
  }

  function testSeasonClockRejectsLegacyControls() public {
    vm.startPrank(admin);
    // Existing Worlds retain their old selector registrations after replacing TickSystem.
    ResourceId systemId = WorldResourceIdLib.encode("sy", "df", "TickSystem");
    IWorld(worldAddress).registerFunctionSelector(systemId, "pause()");
    IWorld(worldAddress).registerFunctionSelector(systemId, "updateTickRate(uint256)");
    uint64 rate = Ticker.getTickRate();
    assertGt(rate, 0);
    _assertLegacyControlsRejected();
    assertTrue(Ticker.getPaused());
    assertEq(Ticker.getTickRate(), rate);

    IWorld(worldAddress).df__unpause();
    vm.warp(block.timestamp + 100);
    _assertLegacyControlsRejected();
    IWorld(worldAddress).df__tick();
    assertFalse(Ticker.getPaused());
    assertEq(Ticker.getTickRate(), rate);
    assertEq(Ticker.getTickNumber(), 100 * uint256(rate));
  }

  function _assertLegacyControlsRejected() internal {
    (bool changed, ) = worldAddress.call(abi.encodeWithSignature("df__updateTickRate(uint256)", 2));
    assertFalse(changed, "World accepted a rate change");
    (bool paused, ) = worldAddress.call(abi.encodeWithSignature("df__pause()"));
    assertFalse(paused, "World accepted a pause");
  }
}
