// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;

import { DelegationControl } from "@latticexyz/world/src/DelegationControl.sol";
import { ResourceId } from "@latticexyz/world/src/WorldResourceId.sol";
import { Player } from "codegen/tables/Player.sol";
import { BurnerToPlayer } from "codegen/tables/BurnerToPlayer.sol";
import { GuildUtils } from "libraries/GuildUtils.sol";
import { PlayerSystem } from "systems/PlayerSystem.sol";
import { PlanetJunkSystem } from "systems/PlanetJunkSystem.sol";
import { DFUtils } from "libraries/DFUtils.sol";

contract DfDelegationControlSystem is DelegationControl {
  /**
   * Verify a delegation.
   * Allow delegation if:
   * 1. The sender is the burner address of the delegator, OR
   * 2. The sender's main address and delegator are in the same guild
   */
  function verify(address delegator, ResourceId resourceId, bytes calldata data) public view returns (bool) {
    // A gameplay signer cannot change ownership, mint/withdraw NFTs, approve spending or rebind itself.
    if (Player.getBurner(delegator) == _msgSender()) {
      if (data.length < 4) return false;
      bytes4 method = bytes4(data[:4]);
      if (ResourceId.unwrap(resourceId) == ResourceId.unwrap(DFUtils.getSystemResourceId("PlayerSystem"))) {
        return method == PlayerSystem.spawnPlayer.selector || method == PlayerSystem.spawnPlayerBls.selector ||
          method == PlayerSystem.initializePlayer.selector;
      }
      if (ResourceId.unwrap(resourceId) == ResourceId.unwrap(DFUtils.getSystemResourceId("PlanetJunkSystem"))) {
        return method == PlanetJunkSystem.addJunk.selector || method == PlanetJunkSystem.addJunkBls.selector ||
          method == PlanetJunkSystem.clearJunk.selector;
      }
      return DFUtils.isValidSystemResourceId(resourceId) ||
        ResourceId.unwrap(resourceId) == ResourceId.unwrap(DFUtils.getSystemResourceId("WithdrawMaterial")) ||
        ResourceId.unwrap(resourceId) == ResourceId.unwrap(DFUtils.getSystemResourceId("PlanetRevealSyst"));
    }

    address playerAddress = BurnerToPlayer.get(bytes32(uint256(uint160(_msgSender()))));

    // Historical rotations may have left a reverse record for an expired burner.
    if (playerAddress == address(0) || Player.getBurner(playerAddress) != _msgSender()) {
      playerAddress = _msgSender();
    }

    if (DFUtils.isValidSystemResourceId(resourceId) != true) {
      return false;
    }

    return GuildUtils.meetGrantRequirement(delegator, playerAddress);
  }
}
