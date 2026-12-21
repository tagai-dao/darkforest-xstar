// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;

import { DelegationControl } from "@latticexyz/world/src/DelegationControl.sol";
import { ResourceId } from "@latticexyz/world/src/WorldResourceId.sol";

/// Register as a non-root World system. Session storage belongs to this deployment.
contract BrowserSession is DelegationControl {
  struct Grant {
    address delegate;
    uint64 expires;
  }

  address public immutable world;
  mapping(address => Grant) public grants;
  event SessionChanged(address indexed player, address indexed delegate, uint64 expires);

  constructor(address world_) {
    require(world_ != address(0));
    world = world_;
  }

  // Called by World.registerDelegation via initCallData. Rotation invalidates the old device.
  function authorize(address delegate, uint64 expires) external {
    require(msg.sender == world, "World only");
    address player = _msgSender();
    require(delegate != address(0) && delegate != player, "Invalid delegate");
    require(expires > block.timestamp && expires <= block.timestamp + 7 days, "Invalid expiry");
    grants[player] = Grant(delegate, expires);
    emit SessionChanged(player, delegate, expires);
  }

  // Also allow a device to disable itself without needing the player's signer.
  function revoke(address player) external {
    require(msg.sender == player || grants[player].delegate == msg.sender, "Unauthorized");
    delete grants[player];
    emit SessionChanged(player, address(0), 0);
  }

  function verify(address player, ResourceId target, bytes calldata data) external view returns (bool) {
    Grant memory grant = grants[player];
    if (msg.sender != world || grant.expires <= block.timestamp || grant.delegate != _msgSender()) return false;
    if (data.length < 4) return false;
    bytes4 selector = bytes4(data[:4]);
    bytes32 id = ResourceId.unwrap(target);
    if (id == system("MoveSystem")) {
      if (selector == 0x31e51546) return true; // revertMove
      // moveBls: dynamic proof offset, 11 signals, population, silver, artifact, reserved, cargo offset.
      if (selector == bytes4(keccak256("moveBls(bytes,uint256[11],uint256,uint256,uint256,uint256,bytes)"))) {
        return data.length >= 4 + 17 * 32 && uint256(bytes32(data[388:420])) > 0
          && uint256(bytes32(data[452:484])) <= type(uint32).max;
      }
      // move: proof (8 words), input (11), population, silver, artifact, materials offset.
      return selector == 0xbbe55f42 && data.length >= 4 + 23 * 32 && uint256(bytes32(data[612:644])) > 0
        && uint256(bytes32(data[676:708])) <= type(uint32).max;
    }
    if (id == system("PlanetUpgradeSys")) return selector == 0x1432e03f;
    if (id == system("PlanetWithdrawSi")) return selector == 0x443a397c;
    if (id == system("WithdrawMaterial")) {
      return selector == 0xa12a82c4
        || (selector == bytes4(keccak256("withdrawResources(uint256,uint256,uint256[11])"))
          && data.length == 4 + 13 * 32);
    }
    if (id == system("PlanetJunkSystem")) {
      // Clearing a registered planet still owned by the player also abandons it.
      if (selector == bytes4(keccak256("clearJunk(uint256)"))) return data.length == 36;
      return selector == 0xb365b33b || selector == bytes4(keccak256("addJunkBls(uint256,uint256,bytes)"));
    }
    if (id == system("ArtifactCreateSy")) {
      return selector == 0xe76aa429 || selector == 0x6cd1ba49
        || selector == bytes4(keccak256("findArtifactBls(bytes,uint256[7])"));
    }
    // Pink bomb impact is dispatched through the artifact namespace, not df.
    // Do not delegate any other proxy or its charge/activate hooks directly.
    if (id == (bytes32("syatf.1") | (bytes32("ProxySystem") >> 128))) {
      if (data.length < 36 || uint256(bytes32(data[4:36])) > type(uint32).max) return false;
      if (selector == 0xf52b85bd) {
        // destroyBls: id, dynamic offset, nine reveal fields, length, 512-byte proof.
        return data.length == 4 + 28 * 32 && uint256(bytes32(data[36:68])) == 11 * 32
          && uint256(bytes32(data[356:388])) == 512;
      }
      return selector == 0x36e0928f && data.length == 4 + 18 * 32; // destroy
    }
    if (id == system("ArtifactSystem")) {
      return selector == 0x9ab914dc || selector == 0xcf88687e || selector == 0x389f3605;
    }
    return false;
  }

  function system(bytes16 name) private pure returns (bytes32) {
    return bytes32("sydf") | (bytes32(name) >> 128);
  }
}
