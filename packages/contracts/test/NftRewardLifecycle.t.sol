// SPDX-License-Identifier: MIT
pragma solidity >=0.8.24;

import { Test } from "forge-std/Test.sol";
import { StoreCore } from "@latticexyz/store/src/StoreCore.sol";
import { EncodedLengths } from "@latticexyz/store/src/EncodedLengths.sol";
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

contract ScoreTestWorld is StakeScoreSystem {
  bool public df__gameEnded;

  constructor() {
    StoreCore.initialize();
    StoreSwitch.setStoreAddress(address(this));
    GamePassNFT._register();
    PlayerScore._register();
    DFXStarConfig._register();
  }

  function approvePool(address token, address factory, address community) external {
    DFXStarConfig.set(address(0), token, factory, community, address(0), 2000);
  }

  function getRecord(ResourceId id, bytes32[] calldata keys) external view returns (bytes memory, EncodedLengths, bytes memory) {
    require(ResourceId.unwrap(id) == ResourceId.unwrap(DFXStarConfig._tableId) && keys.length == 0);
    return StoreCore.getRecord(id, keys);
  }

  function configure(address locker, address pool) external {
    GamePassNFT.set(locker);
    DFXStarConfig.setScoreStakingPool(pool);
  }

  function score(address user, uint256 amount) external {
    PlayerScore.set(user, amount);
  }

  function call(ResourceId id, bytes calldata data) external returns (bytes memory) {
    require(ResourceId.unwrap(id) == ResourceId.unwrap(DFXStarStakingLib.stakeScoreSystemId()));
    (bool ok, bytes memory result) = address(this).call(abi.encodePacked(data, msg.sender, uint256(0)));
    if (!ok) assembly { revert(add(result, 32), mload(result)) }
    return result;
  }
}

contract NftRewardLifecycleTest is Test {
  address admin = makeAddr("admin");
  address owner = makeAddr("owner");
  address player = makeAddr("player");
  ScoreTestWorld world;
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

  function setUp() public {
    vm.warp(30 days);
    world = new ScoreTestWorld();
    address worldAddress = address(world);

    // ─── Deploy Nutbox stack ───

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
    //    policy: 1 era, start=now+10, stop=now+365d, amount=1000/s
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

    world.approvePool(address(dfsToken), address(dfxFactory), communityAddr);

    // 7. Create DFXStar pool (100% ratio)
    uint16[] memory ratios = new uint16[](1);
    ratios[0] = 10000;
    community.adminAddPool("DFXStar Score Staking", ratios, address(dfxFactory), abi.encode(worldAddress));

    // 8. Get pool address
    pool = DFXStarScoreStaking(payable(community.activedPools(0)));


    nft = new TestAiproNft();
    locker = new AiproNftStake(address(nft), admin, worldAddress);
    world.configure(address(locker), address(pool));
    id = nft.mint(owner);
    vm.prank(owner);
    nft.setApprovalForAll(address(locker), true);
    dfsToken.approve(address(calculator), 16_800 ether);
    calculator.inject(address(community), 16_800 ether);
    dfsToken.approve(address(pool), type(uint256).max);
  }

  function test_factoryRequiresWorldConsentBeforeReservation() public {
    ScoreTestWorld fresh = new ScoreTestWorld();
    uint16[] memory ratios = new uint16[](2);
    ratios[0] = 10000;
    vm.expectRevert("World consent missing");
    community.adminAddPool("Early", ratios, address(dfxFactory), abi.encode(address(fresh)));
    fresh.approvePool(address(dfsToken), address(communityFactory), address(community));
    vm.expectRevert("World consent missing");
    community.adminAddPool("Wrong factory", ratios, address(dfxFactory), abi.encode(address(fresh)));
    fresh.approvePool(address(committee), address(dfxFactory), address(community));
    vm.expectRevert("World token mismatch");
    community.adminAddPool("Wrong token", ratios, address(dfxFactory), abi.encode(address(fresh)));
    assertEq(dfxFactory.poolOfWorld(address(fresh)), address(0));

    fresh.approvePool(address(dfsToken), address(dfxFactory), address(community));
    address other = communityFactory.createCommunity(false, address(dfsToken), address(0), "", address(calculator), "");
    uint16[] memory one = new uint16[](1);
    one[0] = 10000;
    vm.expectRevert("World consent missing");
    Community(payable(other)).adminAddPool("Unapproved", one, address(dfxFactory), abi.encode(address(fresh)));
    assertEq(dfxFactory.poolOfWorld(address(fresh)), address(0));
    community.adminAddPool("Approved", ratios, address(dfxFactory), abi.encode(address(fresh)));
    assertEq(dfxFactory.poolOfWorld(address(fresh)), community.activedPools(1));
  }

  function testImmediateStakeClearAndRestake() public {
    world.score(player, 1000);
    vm.prank(owner);
    locker.stake(id, player);
    assertEq(pool.getUserStakedAmount(player), 1000);
    pool.injectRewards(10 ether);
    vm.warp(block.timestamp + 2 hours);
    uint256 earned = pool.getPendingCommunityRewards(player);
    assertGt(earned, 0);
    vm.prank(owner);
    locker.withdraw(id);
    assertEq(pool.getTotalStakedAmount(), 0);
    vm.prank(address(world));
    pool.depositFromGame(admin, 1000);
    pool.injectRewards(20 ether);
    vm.warp(block.timestamp + 2 hours);
    world.score(player, 3500);
    vm.prank(owner);
    locker.stake(id, player);
    assertEq(pool.getUserStakedAmount(player), 3500);
    assertEq(pool.getPendingCommunityRewards(player), earned);
    assertEq(pool.getPendingExternalRewards(player), 10 ether);
    pool.injectRewards(45 ether);
    vm.prank(owner);
    locker.withdraw(id);
    address[] memory pools = new address[](1);
    pools[0] = address(pool);
    vm.startPrank(player);
    community.withdrawPoolsRewards(pools);
    pool.claimExternalRewards();
    vm.stopPrank();
    assertEq(dfsToken.balanceOf(player), earned + 45 ether);
  }

  function testSameScoreRestoredAndFailedClearRollsBack() public {
    world.score(player, 1234);
    vm.startPrank(owner);
    locker.stake(id, player);
    locker.withdraw(id);
    locker.stake(id, player);
    vm.stopPrank();
    assertEq(pool.getTotalStakedAmount(), 1234);
    vm.mockCallRevert(address(pool), abi.encodeCall(pool.clearStakeFromGame, (player)), "failed");
    vm.prank(owner);
    vm.expectRevert(bytes("failed"));
    locker.withdraw(id);
    assertTrue(locker.isPlayerInActiveSeason(player));
    assertEq(nft.ownerOf(id), address(locker));
  }

  function testSelfStakeWithdrawAndRestake() public {
    world.score(owner, 2500);
    vm.prank(owner);
    locker.stake(id, owner);
    assertEq(locker.beneficiaryOf(id), owner);
    assertEq(pool.getUserStakedAmount(owner), 2500);
    pool.injectRewards(12 ether);
    vm.prank(owner);
    locker.withdraw(id);
    assertEq(nft.ownerOf(id), owner);
    assertEq(pool.getTotalStakedAmount(), 0);
    assertEq(pool.getPendingExternalRewards(owner), 12 ether);
    world.score(owner, 3100);
    vm.prank(owner);
    locker.stake(id, owner);
    assertEq(pool.getUserStakedAmount(owner), 3100);
    assertEq(pool.getPendingExternalRewards(owner), 12 ether);
  }

  function testZeroScoreAndPermissions() public {
    vm.startPrank(owner);
    vm.expectRevert(AiproNftStake.InvalidBeneficiary.selector);
    locker.stake(id, address(0));
    locker.stake(id, player);
    vm.stopPrank();
    vm.expectRevert(bytes("Not world"));
    pool.clearStakeFromGame(player);
    vm.prank(player);
    vm.expectRevert(AiproNftStake.NotStaker.selector);
    locker.withdraw(id);
    vm.prank(owner);
    locker.withdraw(id);
    assertEq(nft.ownerOf(id), owner);
  }
}
