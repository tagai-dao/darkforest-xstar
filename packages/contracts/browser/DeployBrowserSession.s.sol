// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;
import { BrowserSession } from "./BrowserSession.sol";
import { IWorldRegistrationSystem } from "@latticexyz/world/src/codegen/interfaces/IWorldRegistrationSystem.sol";
import { ResourceId } from "@latticexyz/world/src/WorldResourceId.sol";

interface IStoreRead {
  function getRecord(bytes32 table, bytes32[] calldata keys) external view returns (bytes memory, bytes32, bytes memory);
}

interface Broadcast {
  function startBroadcast() external;
  function stopBroadcast() external;
}

contract DeployBrowserSession {
  Broadcast constant vm = Broadcast(address(uint160(uint256(keccak256("hevm cheat code")))));

  function run(address world) external {
    require(world.code.length != 0, "World required");
    ResourceId id = ResourceId.wrap(bytes32("sydf") | (bytes32("BrowserSession") >> 128));
    bytes32[] memory keys = new bytes32[](1);
    keys[0] = ResourceId.unwrap(id);
    (bytes memory existing,,) = IStoreRead(world).getRecord(bytes32("tbworld") | (bytes32("Systems") >> 128), keys);
    require(existing.length >= 20 && bytes20(existing) == bytes20(0), "Session system already installed");
    vm.startBroadcast();
    BrowserSession control = new BrowserSession(world);
    IWorldRegistrationSystem(world).registerSystem(id, control, true);
    vm.stopBroadcast();
  }
}
