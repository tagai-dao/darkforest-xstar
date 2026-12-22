// SPDX-License-Identifier: MIT
pragma solidity >=0.8.24;

import { Test } from "forge-std/Test.sol";
import { WorldResourceIdLib } from "@latticexyz/world/src/WorldResourceId.sol";
import { TickSystem } from "systems/internal/TickSystem.sol";
import { GameEnded } from "codegen/tables/GameEnded.sol";
import { StoreSwitch } from "@latticexyz/store/src/StoreSwitch.sol";
import { ResourceId } from "@latticexyz/store/src/ResourceId.sol";
import { DFXStarConfig, GamePassNFT, PlayerScore } from "codegen/index.sol";
import { StakeScoreSystem } from "systems/StakeScoreSystem.sol";
import { DFXStarStakingLib } from "libraries/DFXStarStakingLib.sol";
import { AiproNftStake } from "../src/tokens/AiproNftStake.sol";
import { TestAiproNft } from "./GamePassTest.t.sol";
import { TestDFS } from "./E2E_DFStar_Flow.t.sol";
import { Committee } from "nutbox/Committee.sol";
import { CommunityFactory } from "nutbox/CommunityFactory.sol";
import { Community } from "nutbox/Community.sol";
import { HourlyTickCalculator } from "nutbox/calculators/HourlyTickCalculator.sol";
import { DFXStarScoreStakingFactory } from "nutbox/dapps/dfxstar-score-staking/DFXStarScoreStakingFactory.sol";
import { DFXStarScoreStaking } from "nutbox/dapps/dfxstar-score-staking/DFXStarScoreStaking.sol";

import { RoundReads } from "../script/RoundReads.sol";
import { IMulticall3 } from "forge-std/interfaces/IMulticall3.sol";
import { NamespaceOwner } from "@latticexyz/world/src/codegen/tables/NamespaceOwner.sol";
import { IWorld } from "../src/codegen/world/IWorld.sol";

/// Run with forge test --match-contract BscNftLifecycle --fork-url <BSC_RPC> --fork-block-number 140596614 -vv
contract BscNftLifecycle is Test, RoundReads {
  address constant worldAddress = 0xfaD1cDDAD97113e4c0335FF5A815955c21b2ddca;
  address dfAdmin;

  function keyed(address target, ResourceId table, bytes32 key) private pure returns (IMulticall3.Call3 memory) {
    bytes32[] memory keys = new bytes32[](1);
    keys[0] = key;
    return _row(target, table, keys);
  }
  address admin = makeAddr("df-nft-fork-140596614-admin");
  address owner = makeAddr("df-nft-fork-140596614-owner");
  address player = makeAddr("df-nft-fork-140596614-player");

  TestAiproNft nft;
  AiproNftStake locker;
  uint256 id;
  // Nutbox contracts
  Committee committee;
  CommunityFactory communityFactory;
  HourlyTickCalculator calculator;
  DFXStarScoreStakingFactory dfxFactory;
  Community community;
  DFXStarScoreStaking pool;
  TestDFS dfsToken;

  function prepareFork() private {
    assertEq(block.chainid, 56);
    assertEq(owner.code.length, 0);
    assertEq(player.code.length, 0);
    assertEq(admin.code.length, 0);
    assertEq(block.number, 140596614);
    StoreSwitch.setStoreAddress(worldAddress);
    IMulticall3.Call3[] memory calls = new IMulticall3.Call3[](3);
    calls[1] = keyed(worldAddress, NamespaceOwner._tableId, bytes32("ns"));
    calls[2] = keyed(worldAddress, NamespaceOwner._tableId, bytes32("nsdf"));
    IMulticall3.Result[] memory rows = _read(calls);
    address root = address(bytes20(_data(rows[1], 20)));
    dfAdmin = address(bytes20(_data(rows[2], 20)));
    StakeScoreSystem system = new StakeScoreSystem();
    vm.prank(root);
    IWorld(worldAddress).registerSystem(DFXStarStakingLib.stakeScoreSystemId(), system, true);

    TickSystem tick = new TickSystem();
    ResourceId tickId = WorldResourceIdLib.encode("sy", "df", "ForkTick");
    vm.startPrank(dfAdmin);
    GameEnded.register();
    IWorld(worldAddress).registerSystem(tickId, tick, true);
    IWorld(worldAddress).registerFunctionSelector(tickId, "gameEnded()");
    vm.stopPrank();

    // 1. Committee (all fees = 0)
    committee = new Committee(payable(admin));
    vm.startPrank(admin);
    committee.adminSetCreateCommunityFee(0);
    committee.adminSetCommunitySettingsFee(0);
    committee.adminSetPoolOperationFee(0);
    vm.stopPrank();

    // 2. CommunityFactory
    communityFactory = new CommunityFactory(address(committee));

    // 3. HourlyTickCalculator + whitelist
    calculator = new HourlyTickCalculator(address(communityFactory));
    vm.prank(admin);
    committee.adminAddContract(address(calculator));

    // 4. DFXStarScoreStakingFactory + whitelist
    dfxFactory = new DFXStarScoreStakingFactory(address(communityFactory));
    vm.prank(admin);
    committee.adminAddContract(address(dfxFactory));

    // 5. Deploy DFS token (non-mintable, 1B supply to admin)
    dfsToken = new TestDFS("DFS", "DFS", 1_000_000_000 ether);

    // 6. Create DFS community with existing token
    // Hourly distribution over 168 hours.
    bytes memory policy = "";
    address communityAddr = communityFactory.createCommunity(
      false, // isMintable (existing token, not mintable)
      address(dfsToken), // use our TestDFS
      address(0), // no token factory needed
      bytes(""), // no token meta
      address(calculator),
      policy
    );
    community = Community(payable(communityAddr));

    vm.prank(dfAdmin);
    DFXStarConfig.set(address(0), address(dfsToken), address(dfxFactory), communityAddr, address(this), 5000);

    // 7. Create DFXStar pool (100% ratio)
    uint16[] memory ratios = new uint16[](1);
    ratios[0] = 10000;
    community.adminAddPool("DFXStar Score Staking", ratios, address(dfxFactory), abi.encode(worldAddress));

    // 8. Get pool address
    pool = DFXStarScoreStaking(payable(community.activedPools(0)));

    nft = new TestAiproNft();
    locker = new AiproNftStake(address(nft), admin, worldAddress);
    vm.startPrank(dfAdmin);
    GamePassNFT.set(address(locker));
    DFXStarConfig.setScoreStakingPool(address(pool));
    PlayerScore.set(player, 1000);
    vm.stopPrank();
    id = nft.mint(owner);
    vm.prank(owner);
    nft.setApprovalForAll(address(locker), true);
    dfsToken.approve(address(calculator), 16_800 ether);
    calculator.inject(address(community), 16_800 ether);
    dfsToken.approve(address(pool), type(uint256).max);
  }

  struct State {
    uint256 communityDue;
    uint256 externalDue;
    uint256 balance;
  }

  function check(uint256 score, uint256 stake, uint256 total) private returns (State memory state) {
    IMulticall3.Call3[] memory calls = new IMulticall3.Call3[](9);
    calls[1] = _row(worldAddress, PlayerScore._tableId, PlayerScore.encodeKeyTuple(player));
    calls[2] = IMulticall3.Call3(address(pool), false, abi.encodeCall(pool.getUserStakedAmount, (player)));
    calls[3] = IMulticall3.Call3(address(pool), false, abi.encodeCall(pool.getTotalStakedAmount, ()));
    calls[4] = IMulticall3.Call3(address(pool), false, abi.encodeCall(pool.getPendingAllRewards, (player)));
    calls[5] = IMulticall3.Call3(address(dfsToken), false, abi.encodeCall(dfsToken.balanceOf, (player)));
    calls[6] = IMulticall3.Call3(address(nft), false, abi.encodeCall(nft.ownerOf, (id)));
    calls[7] = IMulticall3.Call3(address(locker), false, abi.encodeCall(locker.beneficiaryOf, (id)));
    calls[8] = IMulticall3.Call3(address(pool), false, abi.encodeCall(pool.getUserStakedAmount, (owner)));
    assertEq(block.number, 140596614);
    IMulticall3.Result[] memory rows = _read(calls);
    assertEq(abi.decode(_data(rows[1], 32), (uint256)), score, "game score");
    assertEq(abi.decode(rows[2].returnData, (uint256)), stake, "stake");
    assertEq(abi.decode(rows[3].returnData, (uint256)), total, "total");
    (state.communityDue, state.externalDue) = abi.decode(rows[4].returnData, (uint256, uint256));
    state.balance = abi.decode(rows[5].returnData, (uint256));
    assertEq(abi.decode(rows[6].returnData, (address)), stake == 0 ? owner : address(locker));
    assertEq(abi.decode(rows[7].returnData, (address)), stake == 0 ? address(0) : player);
    assertEq(abi.decode(rows[8].returnData, (uint256)), 0);
    emit log_named_uint("shares", stake);
    emit log_named_decimal_uint("community", state.communityDue, 18);
    emit log_named_decimal_uint("external", state.externalDue, 18);
    emit log_named_decimal_uint("balance", state.balance, 18);
  }

  function claim(uint256 stake, uint256 total) private {
    State memory beforeClaim = check(3500, stake, total);
    address[] memory pools = new address[](1);
    pools[0] = address(pool);
    vm.prank(player);
    community.withdrawPoolsRewards(pools);
    State memory afterCommunity = check(3500, stake, total);
    assertEq(afterCommunity.balance, beforeClaim.balance + beforeClaim.communityDue);
    assertEq(afterCommunity.communityDue, 0);
    assertEq(afterCommunity.externalDue, beforeClaim.externalDue);
    vm.prank(player);
    pool.claimExternalRewards();
    State memory afterBoth = check(3500, stake, total);
    assertEq(afterBoth.balance, afterCommunity.balance + beforeClaim.externalDue);
    assertEq(afterBoth.externalDue + afterBoth.communityDue, 0);
    vm.prank(player);
    vm.expectRevert(bytes("No rewards"));
    pool.claimExternalRewards();
    vm.prank(player);
    community.withdrawPoolsRewards(pools);
    assertEq(check(3500, stake, total).balance, afterBoth.balance);
  }

  function testRestakeUnchangedScoreAndRollback() public {
    if (block.chainid != 56) vm.skip(true);
    prepareFork();
    vm.prank(owner);
    locker.stake(id, player);
    pool.injectRewards(12 ether);
    vm.warp(block.timestamp + 2 hours);
    State memory first = check(1000, 1000, 1000);
    // Reject the safe transfer after the pool has already settled the exit.
    vm.etch(owner, hex"60006000fd");
    vm.prank(owner);
    vm.expectRevert();
    locker.withdraw(id);
    assertEq(abi.encode(check(1000, 1000, 1000)), abi.encode(first));
    vm.etch(owner, hex"");
    vm.prank(owner);
    locker.withdraw(id);
    vm.warp(block.timestamp + 2 hours);
    assertEq(abi.encode(check(1000, 0, 0)), abi.encode(first));
    vm.prank(owner);
    locker.stake(id, player);
    assertEq(abi.encode(check(1000, 1000, 1000)), abi.encode(first));
    vm.prank(dfAdmin);
    GameEnded.set(true);
    vm.prank(owner);
    locker.withdraw(id);
    assertEq(abi.encode(check(1000, 0, 0)), abi.encode(first));
    vm.prank(owner);
    vm.expectRevert(AiproNftStake.RoundEnded.selector);
    locker.stake(id, player);
  }

  function testFork() public {
    if (block.chainid != 56) vm.skip(true);
    prepareFork();
    check(1000, 0, 0);
    vm.prank(owner);
    locker.stake(id, player);
    check(1000, 1000, 1000);
    pool.injectRewards(10 ether);
    vm.warp(block.timestamp + 2 hours);
    State memory first = check(1000, 1000, 1000);
    assertEq(first.communityDue, 200 ether);
    assertEq(first.externalDue, 10 ether);
    vm.prank(player);
    vm.expectRevert(AiproNftStake.NotStaker.selector);
    locker.withdraw(id);
    vm.prank(owner);
    locker.withdraw(id);
    assertEq(abi.encode(check(1000, 0, 0)), abi.encode(first));
    address other = makeAddr("df-nft-fork-140596614-other");
    uint256 second = nft.mint(other);
    vm.startPrank(dfAdmin);
    PlayerScore.set(admin, 1000);
    PlayerScore.set(player, 3500);
    vm.stopPrank();
    vm.startPrank(other);
    nft.approve(address(locker), second);
    locker.stake(second, admin);
    vm.stopPrank();
    pool.injectRewards(20 ether);
    vm.warp(block.timestamp + 2 hours);
    assertEq(abi.encode(check(3500, 0, 1000)), abi.encode(first));
    vm.prank(owner);
    locker.stake(id, player);
    assertEq(abi.encode(check(3500, 3500, 4500)), abi.encode(first));
    pool.injectRewards(45 ether);
    vm.warp(block.timestamp + 2 hours);
    State memory secondPeriod = check(3500, 3500, 4500);
    assertEq(secondPeriod.communityDue, first.communityDue + uint256(200 ether) * 3500 / 4500);
    assertEq(secondPeriod.externalDue, 45 ether);
    claim(3500, 4500);
    pool.injectRewards(9 ether);
    vm.warp(block.timestamp + 2 hours);
    State memory last = check(3500, 3500, 4500);
    assertEq(last.externalDue, 7 ether);
    assertEq(last.communityDue + secondPeriod.communityDue, first.communityDue + uint256(400 ether) * 3500 / 4500);
    vm.prank(owner);
    locker.withdraw(id);
    assertEq(abi.encode(check(3500, 0, 1000)), abi.encode(last));
    claim(0, 1000);
  }
}
