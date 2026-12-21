// SPDX-License-Identifier: MIT
pragma solidity >=0.8.24;

import "forge-std/Test.sol";
import { WorldResourceIdLib } from "@latticexyz/world/src/WorldResourceId.sol";

import { IWorld } from "../src/codegen/world/IWorld.sol";
import { Player, PlayerData, Counter, TempConfigSet } from "../src/codegen/index.sol";
import { Errors } from "../src/interfaces/errors.sol";
import { Proof } from "../src/lib/SnarkProof.sol";
import { SpawnInput } from "../src/lib/VerificationInput.sol";
import { PlayerSystem } from "../src/systems/PlayerSystem.sol";
import { Planet } from "../src/lib/Planet.sol";
import { PlanetType, SpaceType } from "../src/codegen/common.sol";
import { BaseTest } from "./BaseTest.t.sol";

import { IWorldErrors } from "@latticexyz/world/src/IWorldErrors.sol";
import { BurnerToPlayer } from "../src/codegen/tables/BurnerToPlayer.sol";

contract PlayerTest is BaseTest {
  function setUp() public override {
    super.setUp();

    vm.startPrank(admin);
    // skip snark check
    TempConfigSet.setSkipProofCheck(true);
    IWorld(worldAddress).df__unpause();
    vm.stopPrank();
    _consent(user1, address(this));
  }

  function _consent(address burner, address player) private {
    vm.prank(burner);
    IWorld(worldAddress).df__authorizeBurnerFor(player);
  }

  function testBurnerConsentIsBoundExpiringAndRevocable() public {
    IWorld world = IWorld(worldAddress);
    _consent(user2, address(123));
    vm.expectRevert(PlayerSystem.MissingBurnerConsent.selector);
    world.df__registerPlayer("pilot", user2);
    _consent(user2, address(this));
    _consent(user2, address(0));
    vm.expectRevert(PlayerSystem.MissingBurnerConsent.selector);
    world.df__registerPlayer("pilot", user2);
    _consent(user2, address(this));
    vm.warp(block.timestamp + 1 hours);
    vm.expectRevert(PlayerSystem.MissingBurnerConsent.selector);
    world.df__registerPlayer("pilot", user2);
    _consent(user2, address(this));
    world.df__registerPlayer("pilot", user2);
    vm.prank(user2);
    vm.expectRevert(abi.encodeWithSelector(IWorldErrors.World_DelegationNotFound.selector, address(this), user2));
    world.callFrom(address(this), WorldResourceIdLib.encode("sy","df","PlayerSystem"),
      abi.encodeCall(PlayerSystem.changeBurnerWallet, (user1)));
    world.df__changeBurnerWallet(address(this));
    vm.expectRevert(PlayerSystem.MissingBurnerConsent.selector);
    world.df__changeBurnerWallet(user2);
  }

  function testRegisterPlayer() public {
    uint256 timestamp = block.timestamp;
    IWorld(worldAddress).df__registerPlayer("test", address(1));
    PlayerData memory player = Player.get(address(this));
    assertEq(player.burner, address(1));
    assertEq(player.index, 1);
    assertEq(player.createdAt, timestamp);
    assertEq(player.name, "test");

    vm.expectRevert(Errors.AlreadyRegistered.selector);
    IWorld(worldAddress).df__registerPlayer("test", address(2));

    uint32 playerLimit = uint32(TempConfigSet.getPlayerLimit());
    assertEq(playerLimit, type(uint32).max);

    vm.prank(admin);
    vm.warp(timestamp + 1000);
    Counter.setPlayer(uint32(playerLimit - 1));
    vm.prank(address(1));
    vm.expectRevert(Errors.NameAlreadyTaken.selector);
    IWorld(worldAddress).df__registerPlayer("test", address(2));
    vm.prank(address(1));
    vm.expectRevert(Errors.BurnerAlreadyTaken.selector);
    IWorld(worldAddress).df__registerPlayer("test1", address(1));
    vm.prank(address(1));
    vm.expectRevert(Errors.AlreadyRegisteredAsBurner.selector);
    IWorld(worldAddress).df__registerPlayer("test1", address(3));
    _consent(address(2), address(11));
    vm.prank(address(11));
    IWorld(worldAddress).df__registerPlayer("test1", address(2));
    player = Player.get(address(11));
    assertEq(player.burner, address(2));
    assertEq(player.index, playerLimit);
    assertEq(player.createdAt, timestamp + 1000);
    assertEq(player.name, "test1");

    vm.expectRevert(Errors.PlayerLimitReached.selector);
    vm.prank(address(22));
    IWorld(worldAddress).df__registerPlayer("test2", address(22));
  }

  function testChangePlayerName() public {
    vm.expectRevert(Errors.NotRegistered.selector);
    IWorld(worldAddress).df__changePlayerName("test1");

    IWorld(worldAddress).df__registerPlayer("test", address(1));
    PlayerData memory player = Player.get(address(this));
    assertEq(player.name, "test");

    vm.expectRevert(Errors.NameAlreadyTaken.selector);
    IWorld(worldAddress).df__changePlayerName("test");
    IWorld(worldAddress).df__changePlayerName("test1");
    player = Player.get(address(this));
    assertEq(player.name, "test1");
  }

  function testRegressionRotationClearsPreviousBinding() public {
    IWorld(worldAddress).df__registerPlayer("rotation", user1);
    _consent(user2, address(this));
    IWorld(worldAddress).df__changeBurnerWallet(user2);
    assertEq(BurnerToPlayer.get(bytes32(uint256(uint160(user1)))), address(0));
  }

  function testRegressionHistoricalBurnerCannotDelegate() public {
    IWorld world = IWorld(worldAddress);
    _consent(user2, address(this));
    world.df__registerPlayer("rotation", user2);
    vm.prank(admin);
    BurnerToPlayer.set(bytes32(uint256(uint160(user1))), address(this));
    bytes memory query = abi.encodeWithSignature("isMoveReverted(uint64)", uint64(0));
    vm.prank(user2);
    assertFalse(
      abi.decode(world.callFrom(address(this), WorldResourceIdLib.encode("sy", "df", "MoveSystem"), query), (bool))
    );
    vm.prank(user1);
    vm.expectRevert(abi.encodeWithSelector(IWorldErrors.World_DelegationNotFound.selector, address(this), user1));
    world.callFrom(address(this), WorldResourceIdLib.encode("sy", "df", "MoveSystem"), query);
  }

  function testChangeBurnerWallet() public {
    vm.expectRevert(Errors.NotRegistered.selector);
    IWorld(worldAddress).df__changeBurnerWallet(address(1));

    IWorld(worldAddress).df__registerPlayer("test", address(1));
    PlayerData memory player = Player.get(address(this));
    assertEq(player.burner, address(1));

    vm.expectRevert(Errors.BurnerAlreadyTaken.selector);
    IWorld(worldAddress).df__changeBurnerWallet(address(1));
    _consent(address(2), address(this));
    IWorld(worldAddress).df__changeBurnerWallet(address(2));
    player = Player.get(address(this));
    assertEq(player.burner, address(2));
  }

  function testSpawnPlayer() public {
    Proof memory proof;
    SpawnInput memory input;
    input.planetHash = 4194292 + 1; // in order to get a planet of lvl 0
    input.perlin = 1;
    // 80000 落在 75000 到 87500 的星云环里。112500 已经出了这圈，不能再当家。
    input.radiusSquare = 80000 ** 2;

    vm.expectRevert(Errors.NotRegistered.selector);
    IWorld(worldAddress).df__spawnPlayer(proof, input);

    IWorld(worldAddress).df__registerPlayer("test", address(1));
    IWorld(worldAddress).df__spawnPlayer(proof, input);
    Planet memory planet = IWorld(worldAddress).df__readPlanet(input.planetHash);
    assertEq(planet.owner, address(this));
    assertEq(planet.level, 0);
    assertEq(uint8(planet.planetType), uint8(PlanetType.PLANET));
    assertEq(uint8(planet.spaceType), uint8(SpaceType.NEBULA));
    vm.expectRevert(Errors.AlreadySpawned.selector);
    IWorld(worldAddress).df__spawnPlayer(proof, input);

    vm.prank(address(3));
    IWorld(worldAddress).df__registerPlayer("outer", address(3));
    input.planetHash = 4194292 + 2;
    input.radiusSquare = 90000 ** 2;
    vm.prank(address(3));
    vm.expectRevert(Errors.InvalidSpawnPlanet.selector);
    IWorld(worldAddress).df__spawnPlayer(proof, input);
  }

  function testSpawnPlayerFromBurner() public {
    IWorld(worldAddress).df__registerPlayer("test", address(1));
    Proof memory proof;
    SpawnInput memory input;
    input.planetHash = 4194292 + 1; // in order to get a planet of lvl 0
    input.perlin = 1;
    input.radiusSquare = 80000 ** 2;

    vm.prank(address(2));
    vm.expectRevert();
    IWorld(worldAddress).callFrom(
      address(this),
      WorldResourceIdLib.encode("sy", "df", "PlayerSystem"),
      abi.encodeWithSelector(PlayerSystem.spawnPlayer.selector, proof, input)
    );

    vm.prank(address(1));
    IWorld(worldAddress).callFrom(
      address(this),
      WorldResourceIdLib.encode("sy", "df", "PlayerSystem"),
      abi.encodeWithSelector(PlayerSystem.spawnPlayer.selector, proof, input)
    );
    Planet memory planet = IWorld(worldAddress).df__readPlanet(input.planetHash);
    assertEq(planet.owner, address(this));
    assertEq(planet.level, 0);
    assertEq(uint8(planet.planetType), uint8(PlanetType.PLANET));
    assertEq(uint8(planet.spaceType), uint8(SpaceType.NEBULA));

    vm.expectRevert(Errors.AlreadySpawned.selector);
    vm.prank(address(1));
    IWorld(worldAddress).callFrom(
      address(this),
      WorldResourceIdLib.encode("sy", "df", "PlayerSystem"),
      abi.encodeWithSelector(PlayerSystem.spawnPlayer.selector, proof, input)
    );
  }
}
