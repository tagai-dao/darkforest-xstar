// SPDX-License-Identifier: MIT
pragma solidity >=0.8.24;

import { BaseTest } from "./BaseTest.t.sol";
import { IWorld } from "../src/codegen/world/IWorld.sol";
import { Counter } from "../src/codegen/tables/Counter.sol";
import { Guild } from "../src/codegen/tables/Guild.sol";
import { GuildConfig } from "../src/codegen/tables/GuildConfig.sol";
import { GuildMemberScore } from "../src/codegen/tables/GuildMemberScore.sol";
import { PlayerScore } from "../src/codegen/tables/PlayerScore.sol";
import { PlanetType, SpaceType, MaterialType } from "../src/codegen/common.sol";
import { Ticker } from "../src/codegen/tables/Ticker.sol";

/// @notice 公会分只累计在会期间的提取得分；入会不带分，退会不扣分。
contract GuildScoreTest is BaseTest {
  address user3 = address(3);
  uint256 nextPlanet = 1000;
  uint256 constant WITHDRAW_SILVER = 300_000_000;
  uint256 constant WOOD_AMOUNT = 300_000_000;
  uint256 constant WOOD_SCORE = WOOD_AMOUNT * 110;

  function setUp() public override {
    super.setUp();

    vm.startPrank(admin);
    if (Ticker.getPaused()) {
      IWorld(worldAddress).df__unpause();
    }
    vm.stopPrank();

    _register(user1, "guild-score-1");
    _register(user2, "guild-score-2");
    _register(user3, "guild-score-3");
  }

  function testCreateAndJoinDoNotImportExistingScore() public {
    _withdrawSilver(user1);
    assertEq(PlayerScore.get(user1), WITHDRAW_SILVER);

    uint8 guildId = _createGuild(user1, "alpha");
    assertEq(Guild.getSilver(guildId), 0);
    assertEq(GuildMemberScore.get(guildId, user1), 0);

    _withdrawSilver(user2);
    _inviteAndJoin(user1, user2, guildId);
    assertEq(Guild.getSilver(guildId), 0);
    assertEq(GuildMemberScore.get(guildId, user2), 0);
    assertEq(PlayerScore.get(user2), WITHDRAW_SILVER);
  }

  function testInGuildWithdrawAddsSilverAndMaterialScore() public {
    uint8 guildId = _createGuild(user1, "alpha");
    uint256 planetHash = _readyRip(user1);
    uint256[11] memory amounts;
    amounts[1] = WOOD_AMOUNT; // MaterialType 2 = LIVING_WOOD

    vm.prank(user1);
    IWorld(worldAddress).df__withdrawResources(planetHash, WITHDRAW_SILVER, amounts);

    uint256 expected = WITHDRAW_SILVER + WOOD_SCORE;
    assertEq(PlayerScore.get(user1), expected);
    assertEq(Guild.getSilver(guildId), expected);
    assertEq(GuildMemberScore.get(guildId, user1), expected);
  }

  function testLeaveKeepsGuildScoreAndStopsLaterCredit() public {
    uint8 guildId = _createGuild(user1, "alpha");
    _inviteAndJoin(user1, user2, guildId);

    _withdrawSilver(user2);
    assertEq(Guild.getSilver(guildId), WITHDRAW_SILVER);
    assertEq(GuildMemberScore.get(guildId, user2), WITHDRAW_SILVER);

    vm.prank(user2);
    IWorld(worldAddress).df__leaveGuild();
    assertEq(Guild.getSilver(guildId), WITHDRAW_SILVER);
    assertEq(GuildMemberScore.get(guildId, user2), WITHDRAW_SILVER);

    _withdrawSilver(user2);
    assertEq(PlayerScore.get(user2), WITHDRAW_SILVER * 2);
    assertEq(Guild.getSilver(guildId), WITHDRAW_SILVER);
    assertEq(GuildMemberScore.get(guildId, user2), WITHDRAW_SILVER);
  }

  function testNewGuildOnlyReceivesScoreAfterJoining() public {
    uint8 guildA = _createGuild(user1, "alpha");
    _inviteAndJoin(user1, user2, guildA);
    _withdrawSilver(user2);

    vm.prank(user2);
    IWorld(worldAddress).df__leaveGuild();
    _passLeaveCooldown();

    uint8 guildB = _createGuild(user3, "beta");
    _inviteAndJoin(user3, user2, guildB);
    assertEq(Guild.getSilver(guildB), 0);
    assertEq(GuildMemberScore.get(guildB, user2), 0);

    _withdrawSilver(user2);
    assertEq(Guild.getSilver(guildA), WITHDRAW_SILVER);
    assertEq(Guild.getSilver(guildB), WITHDRAW_SILVER);
    assertEq(GuildMemberScore.get(guildA, user2), WITHDRAW_SILVER);
    assertEq(GuildMemberScore.get(guildB, user2), WITHDRAW_SILVER);
  }

  function testRejoinSameGuildKeepsCumulativeMemberScore() public {
    uint8 guildId = _createGuild(user1, "alpha");
    _inviteAndJoin(user1, user2, guildId);
    _withdrawSilver(user2);

    vm.prank(user2);
    IWorld(worldAddress).df__leaveGuild();
    _passLeaveCooldown();
    _inviteAndJoin(user1, user2, guildId);
    assertEq(GuildMemberScore.get(guildId, user2), WITHDRAW_SILVER);

    _withdrawSilver(user2);
    assertEq(Guild.getSilver(guildId), WITHDRAW_SILVER * 2);
    assertEq(GuildMemberScore.get(guildId, user2), WITHDRAW_SILVER * 2);
  }

  function _register(address player, string memory name) private {
    vm.prank(player);
    IWorld(worldAddress).df__registerPlayer(name, player);
  }

  function _createGuild(address owner, string memory name) private returns (uint8 guildId) {
    uint256 fee = GuildConfig.getCreateFee();
    vm.deal(owner, fee);
    vm.prank(owner);
    IWorld(worldAddress).df__createGuild{ value: fee }(name);
    guildId = uint8(Counter.getGuild());
  }

  function _passLeaveCooldown() private {
    vm.warp(block.timestamp + GuildConfig.getCooldownTicks() + 1);
  }

  function _inviteAndJoin(address leader, address invitee, uint8 guildId) private {
    vm.prank(leader);
    IWorld(worldAddress).df__inviteToGuild(invitee);
    vm.prank(invitee);
    IWorld(worldAddress).df__acceptInvitation(guildId);
  }

  function _withdrawSilver(address player) private {
    uint256 planetHash = _readyRip(player);
    vm.prank(player);
    IWorld(worldAddress).df__withdrawSilver(planetHash, WITHDRAW_SILVER);
  }

  function _readyRip(address owner) private returns (uint256 planetHash) {
    planetHash = nextPlanet++;
    vm.startPrank(admin);
    IWorld(worldAddress).df__createPlanet(
      planetHash,
      owner,
      0,
      9,
      PlanetType.SPACETIME_RIP,
      SpaceType.SPACE,
      800_000_000,
      800_000_000,
      0
    );
    IWorld(worldAddress).df__addMaterial(planetHash, MaterialType(2), WOOD_AMOUNT);
    vm.stopPrank();
  }
}
