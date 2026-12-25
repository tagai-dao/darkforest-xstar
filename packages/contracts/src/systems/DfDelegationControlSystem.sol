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
      // 粉红炸弹摧毁走神器命名空间，不能把整个 ProxySystem 都放开。
      if (_pinkBombDestroy(resourceId, data)) return true;
      return DFUtils.isValidSystemResourceId(resourceId) ||
        ResourceId.unwrap(resourceId) == ResourceId.unwrap(DFUtils.getSystemResourceId("WithdrawMaterial")) ||
        ResourceId.unwrap(resourceId) == ResourceId.unwrap(DFUtils.getSystemResourceId("PlanetRevealSyst"));
    }

    address playerAddress = BurnerToPlayer.get(bytes32(uint256(uint160(_msgSender()))));

    // Historical rotations may have left a reverse record for an expired burner.
    if (playerAddress == address(0) || Player.getBurner(playerAddress) != _msgSender()) {
      playerAddress = _msgSender();
    }

    // 公会代管可以完成粉红炸弹到达后的摧毁，其余神器操作仍走 ArtifactSystem。
    if (_pinkBombDestroy(resourceId, data)) {
      return GuildUtils.meetGrantRequirement(delegator, playerAddress);
    }

    if (DFUtils.isValidSystemResourceId(resourceId) != true) {
      return false;
    }

    return GuildUtils.meetGrantRequirement(delegator, playerAddress);
  }

  /// 只放行粉红炸弹的 destroy / destroyBls，并核对参数长度。
  function _pinkBombDestroy(ResourceId resourceId, bytes calldata data) private pure returns (bool) {
    if (data.length < 4) return false;
    if (ResourceId.unwrap(resourceId) != (bytes32("syatf.1") | (bytes32("ProxySystem") >> 128))) {
      return false;
    }
    if (data.length < 36 || uint256(bytes32(data[4:36])) > type(uint32).max) return false;
    bytes4 selector = bytes4(data[:4]);
    if (selector == 0xf52b85bd) {
      return data.length == 4 + 28 * 32 && uint256(bytes32(data[36:68])) == 11 * 32
        && uint256(bytes32(data[356:388])) == 512;
    }
    return selector == 0x36e0928f && data.length == 4 + 18 * 32;
  }
}
