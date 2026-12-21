// SPDX-License-Identifier: MIT
pragma solidity >=0.8.24;

import { Test } from "forge-std/Test.sol";
import { StoreCore } from "@latticexyz/store/src/StoreCore.sol";
import { GameEnded } from "codegen/tables/GameEnded.sol";
import { TickSystem } from "systems/internal/TickSystem.sol";

contract NutboxGamePassPolicyTest is Test, TickSystem {
  function testPlanetSyncOnlyStopsAtEnd() public {
    StoreCore.initialize();
    StoreCore.registerInternalTables();
    GameEnded.register();
    this.checkPlanetSyncGamePass(address(123));
    GameEnded.set(true);
    vm.expectRevert(GameAlreadyEnded.selector);
    this.checkPlanetSyncGamePass(address(123));
  }
}
