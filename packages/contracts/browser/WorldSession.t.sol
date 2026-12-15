// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;
import { BrowserSession, ResourceId } from "./BrowserSession.sol";
import { WorldFactory, IBaseWorld } from "@latticexyz/world/src/WorldFactory.sol";
import {
  InitModule,
  AccessManagementSystem,
  BalanceTransferSystem,
  BatchCallSystem,
  RegistrationSystem,
  System
} from "@latticexyz/world/src/modules/init/InitModule.sol";

interface Clock {
  function warp(uint256) external;
}

contract UpgradeProbe is System {
  function upgradePlanet(uint256, uint256, uint256, uint256) external view returns (address) {
    return _msgSender();
  }
}

contract Device {
  function play(IBaseWorld world, address player, ResourceId target) external returns (address) {
    return abi.decode(
      world.callFrom(player, target, abi.encodeCall(UpgradeProbe.upgradePlanet, (1, 1, 0, 0))), (address)
    );
  }

  function revoke(BrowserSession session, address player) external {
    session.revoke(player);
  }
}

contract WorldSessionTest {
  IBaseWorld world;
  BrowserSession controller;
  Device device = new Device();
  ResourceId constant CONTROL = ResourceId.wrap(bytes32("sydf") | (bytes32("BrowserSession") >> 128));
  ResourceId constant UPGRADE = ResourceId.wrap(bytes32("sydf") | (bytes32("PlanetUpgradeSys") >> 128));

  function setUp() public {
    InitModule init = new InitModule(
      new AccessManagementSystem(), new BalanceTransferSystem(), new BatchCallSystem(), new RegistrationSystem()
    );
    world = IBaseWorld(new WorldFactory(init).deployWorld("browser"));
    world.registerNamespace(ResourceId.wrap(bytes32("nsdf")));
    controller = new BrowserSession(address(world));
    world.registerSystem(CONTROL, controller, true);
    world.registerSystem(UPGRADE, new UpgradeProbe(), true);
  }

  function authorize() internal {
    world.registerDelegation(
      address(device),
      CONTROL,
      abi.encodeCall(controller.authorize, (address(device), uint64(block.timestamp + 1 days)))
    );
  }

  function denied() internal {
    (bool ok,) = address(device).call(abi.encodeCall(device.play, (world, address(this), UPGRADE)));
    require(!ok, "unexpected access");
  }

  function testWorldLifecycle() public {
    denied();
    authorize();
    require(device.play(world, address(this), UPGRADE) == address(this));
    world.unregisterDelegation(address(device));
    denied();
    authorize();
    device.revoke(controller, address(this));
    denied();
    authorize();
    Clock(address(uint160(uint256(keccak256("hevm cheat code"))))).warp(block.timestamp + 1 days);
    denied();
  }
}
