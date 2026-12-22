// SPDX-License-Identifier: MIT
pragma solidity >=0.8.24;

import { Systems } from "@latticexyz/world/src/codegen/tables/Systems.sol";
import { WorldResourceIdLib } from "@latticexyz/world/src/WorldResourceId.sol";
import { BaseTest } from "./BaseTest.t.sol";
import { IWorld } from "../src/codegen/world/IWorld.sol";
import { PlanetType, SpaceType } from "../src/codegen/common.sol";
import { DFXStarConfig } from "../src/codegen/tables/DFXStarConfig.sol";
import { SilverBurnStats } from "../src/codegen/tables/SilverBurnStats.sol";
import { SilverPurchaseConfig } from "../src/codegen/tables/SilverPurchaseConfig.sol";
import { PlanetAddJunkTick } from "../src/codegen/tables/PlanetAddJunkTick.sol";
import { Planet } from "../src/codegen/tables/Planet.sol";
import { Ticker } from "../src/codegen/tables/Ticker.sol";
import { Committee } from "nutbox/Committee.sol";
import { CommunityFactory } from "nutbox/CommunityFactory.sol";
import { Community } from "nutbox/Community.sol";
import { HourlyTickCalculator } from "nutbox/calculators/HourlyTickCalculator.sol";
import { IMulticall3 } from "forge-std/interfaces/IMulticall3.sol";
import { DFXStarScoreStakingFactory } from "nutbox/dapps/dfxstar-score-staking/DFXStarScoreStakingFactory.sol";
import { DFXStarScoreStaking } from "nutbox/dapps/dfxstar-score-staking/DFXStarScoreStaking.sol";
import { ERC20 } from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import { Errors } from "../src/interfaces/errors.sol";
import { BuySilverSystem } from "../src/systems/BuySilverSystem.sol";

interface IWorldBuySilverQuote {
  function df__quoteBuySilver(uint256 planetHash, uint8 tier) external view returns (uint256 price, uint256 silver);
}

/// @dev An unrelated caller that rejects any attempt to use it as a store.
contract NutboxNonWorldCaller {
  error UnexpectedStoreRead();

  fallback() external {
    revert UnexpectedStoreRead();
  }
}

/// @dev Simple ERC20 for testing (non-mintable, pre-minted supply).
contract TestDFS is ERC20 {
  constructor(string memory name_, string memory symbol_, uint256 supply) ERC20(name_, symbol_) {
    _mint(msg.sender, supply);
  }
}

/// @notice E2E flow with real Nutbox contracts: Committee → Community → DFXStarPool → withdraw → buySilver
contract E2E_DFStar_Flow is BaseTest {
  uint256 ripHash = uint256(keccak256("rip-planet"));
  uint256 planetHash = uint256(keccak256("buy-silver-planet"));

  // Nutbox contracts
  Committee committee;
  CommunityFactory communityFactory;
  HourlyTickCalculator calculator;
  DFXStarScoreStakingFactory dfxFactory;
  Community community;
  DFXStarScoreStaking pool;
  TestDFS dfsToken;

  function setUp() public override {
    super.setUp();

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

    vm.prank(admin);
    DFXStarConfig.set(address(0), address(dfsToken), address(dfxFactory), communityAddr, address(this), 5000);

    // 7. Create DFXStar pool (100% ratio)
    uint16[] memory ratios = new uint16[](1);
    ratios[0] = 10000;
    community.adminAddPool("DFXStar Score Staking", ratios, address(dfxFactory), abi.encode(worldAddress));

    // 8. Get pool address
    pool = DFXStarScoreStaking(payable(community.activedPools(0)));

    // Bind the authorized pool before starting the round.
    vm.startPrank(admin);
    IWorld(worldAddress).df__bindScorePool(address(pool));
    if (Ticker.getPaused()) {
      IWorld(worldAddress).df__unpause();
    }

    // 11. Configure SilverPurchaseConfig
    uint256[3] memory prices;
    uint256[3] memory silvers;
    prices[0] = 10_000 ether;
    prices[1] = 80_000 ether;
    prices[2] = 600_000 ether;
    silvers[0] = 10_000 * 1000;
    silvers[1] = 100_000 * 1000;
    silvers[2] = 1_000_000 * 1000;
    SilverPurchaseConfig.setTierPrices(prices);
    SilverPurchaseConfig.setTierSilverAmounts(silvers);

    // 12. Create SPACETIME_RIP for withdraw
    IWorld(worldAddress).df__createPlanet(
      ripHash,
      user1,
      0,
      5,
      PlanetType.SPACETIME_RIP,
      SpaceType.SPACE,
      800_000_000,
      800_000_000,
      0
    );
    IWorld(worldAddress).df__setPlanetJunkOwner(ripHash, user1, 5);
    PlanetAddJunkTick.set(bytes32(ripHash), 1);

    // 13. Create regular PLANET for buySilver
    IWorld(worldAddress).df__createPlanet(
      planetHash,
      user1,
      0,
      5,
      PlanetType.PLANET,
      SpaceType.SPACE,
      100_000_000,
      50_000_000,
      0
    );
    IWorld(worldAddress).df__setPlanetJunkOwner(planetHash, user1, 5);
    PlanetAddJunkTick.set(bytes32(planetHash), 1);

    vm.stopPrank();

    // 登记的是调用者。购银和提现都由 user1 发起。
    vm.prank(user1);
    IWorld(worldAddress).df__registerPlayer("e2e-player", user1);

    // 15. Transfer DFS tokens to user for buySilver
    dfsToken.transfer(user1, 10_000_000 ether);
  }

  // ─── Test: Committee whitelist is correct ───

  function test_committeeWhitelist() public view {
    assertTrue(committee.verifyContract(address(calculator)), "calculator not whitelisted");
    assertTrue(committee.verifyContract(address(dfxFactory)), "dfxFactory not whitelisted");
  }

  // ─── Test: Pool is correctly wired ───

  function test_poolWiring() public view {
    assertEq(pool.community(), communityAddr(), "pool.community mismatch");
    assertEq(pool.factory(), address(dfxFactory), "pool.factory mismatch");
    assertEq(pool.world(), worldAddress, "pool.world mismatch");
    assertEq(dfxFactory.poolOfWorld(worldAddress), address(pool), "factory binding mismatch");
    assertEq(pool.getTotalStakedAmount(), 0, "initial totalStaked should be 0");
  }

  // ─── Test: Withdraw silver → depositFromGame on real pool ───

  function test_withdrawSilver_depositsToRealPool() public {
    uint256 withdrawAmount = 300_000_000;

    vm.prank(user1);
    IWorld(worldAddress).df__withdrawSilver(ripHash, withdrawAmount);

    // Verify real pool state
    assertEq(pool.getUserStakedAmount(user1), withdrawAmount, "user staked amount mismatch");
    assertEq(pool.getTotalStakedAmount(), withdrawAmount, "total staked mismatch");
  }

  // ─── Test: Buy silver injects rewards to real pool ───

  function test_buySilver_rejectsDirectCallerBeforeReadingWorldState() public {
    NutboxNonWorldCaller caller = new NutboxNonWorldCaller();
    address spender = _buySilverSystem();
    assertGt(spender.code.length, 0);
    bytes memory callData = abi.encodeCall(BuySilverSystem.buySilver, (planetHash, 0, 34_000 ether, block.timestamp + 300));

    // An ordinary direct call must fail at the authorization boundary before consulting caller state.
    vm.prank(address(caller));
    (bool ok, bytes memory result) = spender.call(callData);

    assertFalse(ok, "direct call must be rejected");
    assertEq(result, abi.encodeWithSelector(BuySilverSystem.UntrustedBuySilverWorld.selector));
    assertTrue(
      bytes4(result) != NutboxNonWorldCaller.UnexpectedStoreRead.selector,
      "spender consulted a non-World caller"
    );
  }

  function test_buySilver_injectsRewardsToRealPool() public {
    vm.prank(admin);
    IWorld(worldAddress).df__updateSilverBurnBps(2000);
    // Step 1: Withdraw to seed totalStaked > 0
    vm.prank(user1);
    IWorld(worldAddress).df__withdrawSilver(ripHash, 300_000_000);

    uint256 userBalBefore = dfsToken.balanceOf(user1);

    // 5 级 20% 原价 34000。这颗星和裂隙都是 5 级，进度不再打折。
    vm.startPrank(user1);
    dfsToken.approve(_buySilverSystem(), 34_000 ether);
    IWorld(worldAddress).df__buySilver(planetHash, 0, 1_000_000 ether, block.timestamp + 300);
    vm.stopPrank();

    uint256 userBalAfter = dfsToken.balanceOf(user1);
    assertEq(userBalBefore - userBalAfter, 34_000 ether, "user should pay 34,000 DFS");
    assertEq(dfsToken.balanceOf(address(pool)), 27_200 ether, "80% to DFX");
    assertEq(dfsToken.balanceOf(_burnAddress()), 6_800 ether, "20% burned");
  }

  function test_buySilver_usesTheWorldQuoteFromTheBoundSystem() public {
    address spender = _buySilverSystem();
    assertEq(BuySilverSystem(spender).trustedWorld(), worldAddress);
    vm.prank(user1);
    IWorld(worldAddress).df__withdrawSilver(ripHash, 300_000_000);
    vm.prank(user2);
    (uint256 price, uint256 silver) = IWorldBuySilverQuote(worldAddress).df__quoteBuySilver(planetHash, 0);
    assertEq(price, 34_000 ether);
    assertEq(silver, 10_000_000);

    uint256 balanceBefore = dfsToken.balanceOf(user1);
    uint256 silverBefore = Planet.getSilver(bytes32(planetHash));
    vm.startPrank(user1);
    dfsToken.approve(spender, price);
    IWorld(worldAddress).df__buySilver(planetHash, 0, 1_000_000 ether, block.timestamp + 300);
    vm.stopPrank();

    assertEq(balanceBefore - dfsToken.balanceOf(user1), price);
    assertEq(Planet.getSilver(bytes32(planetHash)) - silverBefore, silver);
  }

  function test_buySilver_feeExemptionMustCoverActualSpender() public {
    vm.prank(user1);
    IWorld(worldAddress).df__withdrawSilver(ripHash, 300_000_000);

    address spender = _buySilverSystem();
    vm.startPrank(admin);
    committee.adminSetPoolOperationFee(0.001 ether);
    committee.adminAddFeeFreeAddress(worldAddress);
    vm.stopPrank();

    vm.startPrank(user1);
    dfsToken.approve(spender, 34_000 ether);
    vm.expectRevert(bytes("Insufficient fee"));
    IWorld(worldAddress).df__buySilver(planetHash, 0, 1_000_000 ether, block.timestamp + 300);
    vm.stopPrank();
    assertEq(dfsToken.balanceOf(address(pool)), 0, "failed purchase must not fund the pool");
    assertEq(dfsToken.balanceOf(_burnAddress()), 0, "failed purchase must not burn tokens");
    assertEq(_burnSnapshot(spender)[5], 0, "revert must roll back the World burn counter");

    vm.prank(admin);
    committee.adminAddFeeFreeAddress(spender);
    vm.prank(user1);
    IWorld(worldAddress).df__buySilver(planetHash, 0, 1_000_000 ether, block.timestamp + 300);
    assertEq(dfsToken.balanceOf(address(pool)), 17_000 ether);
  }

  function _burnSnapshot(address spender) private returns (uint256[6] memory amounts) {
    IMulticall3 mc = IMulticall3(0xcA11bde05977b3631167028862bE2a173976CA11);
    assertEq(address(mc).codehash, 0xd5c15df687b16f2ff992fc8d767b4216323184a2bbc6ee2f9c398c318e770891);
    IMulticall3.Call3[] memory calls = new IMulticall3.Call3[](7);
    calls[0] = IMulticall3.Call3(address(mc), false, abi.encodeCall(mc.getBlockNumber, ()));
    address[5] memory holders = [user1, address(community), _burnAddress(), address(pool), spender];
    for (uint256 i; i < holders.length; ++i) {
      calls[i + 1] = IMulticall3.Call3(address(dfsToken), false, abi.encodeCall(dfsToken.balanceOf, (holders[i])));
    }
    calls[6] = IMulticall3.Call3(worldAddress, false, abi.encodeWithSignature(
      "getRecord(bytes32,bytes32[])", SilverBurnStats._tableId, new bytes32[](0)
    ));
    IMulticall3.Result[] memory rows = mc.aggregate3(calls);
    assertEq(rows.length, 7);
    assertEq(abi.decode(rows[0].returnData, (uint256)), block.number);
    for (uint256 i; i < holders.length; ++i) {
      amounts[i] = abi.decode(rows[i + 1].returnData, (uint256));
    }
    (bytes memory data,,) = abi.decode(rows[6].returnData, (bytes, bytes32, bytes));
    amounts[5] = data.length == 0 ? 0 : abi.decode(data, (uint256));
  }

  function testFuzzBurnConservesPaymentAndIgnoresOtherTransfers(uint16 rawBps, bool staked) public {
    uint16 bps = uint16(bound(rawBps, 0, 10_000));
    address spender = _buySilverSystem();
    uint256 price = 34_000 ether;
    vm.prank(admin);
    IWorld(worldAddress).df__updateSilverBurnBps(bps);
    if (staked) {
      vm.prank(user1);
      IWorld(worldAddress).df__withdrawSilver(ripHash, 300_000_000);
    }
    dfsToken.transfer(_burnAddress(), 1337 ether);
    vm.startPrank(user1);
    dfsToken.approve(spender, price);
    IWorld(worldAddress).df__buySilver(planetHash, 0, 1_000_000 ether, block.timestamp + 300);
    vm.stopPrank();

    uint256[6] memory state = _burnSnapshot(spender);
    uint256 burned = staked ? price * bps / 10_000 : 0;
    assertEq(10_000_000 ether - state[0], price);
    assertEq(state[1], staked ? 0 : price);
    assertEq(state[2] - 1337 ether, burned);
    assertEq(state[3], staked ? price - burned : 0);
    assertEq(state[4], 0);
    assertEq(state[5], burned);
    assertEq(state[1] + state[3] + state[5], price);
  }

  function _pendingCommunity(address first, address second) internal returns (uint256, uint256) {
    IMulticall3 mc = IMulticall3(0xcA11bde05977b3631167028862bE2a173976CA11);
    assertEq(address(mc).codehash, 0xd5c15df687b16f2ff992fc8d767b4216323184a2bbc6ee2f9c398c318e770891);
    IMulticall3.Call3[] memory calls = new IMulticall3.Call3[](3);
    calls[0] = IMulticall3.Call3(address(mc), false, abi.encodeCall(mc.getBlockNumber, ()));
    calls[1] = IMulticall3.Call3(address(pool), false, abi.encodeCall(pool.getPendingCommunityRewards, (first)));
    calls[2] = IMulticall3.Call3(address(pool), false, abi.encodeCall(pool.getPendingCommunityRewards, (second)));
    IMulticall3.Result[] memory rows = mc.aggregate3(calls);
    assertEq(rows.length, 3);
    assertEq(abi.decode(rows[0].returnData, (uint256)), block.number);
    return (abi.decode(rows[1].returnData, (uint256)), abi.decode(rows[2].returnData, (uint256)));
  }

  function testCommunityDebtPreservedWhenAnotherPlayerJoinsAndFirstTopsUp() public {
    address second = makeAddr("second-staker");
    vm.startPrank(user1);
    dfsToken.approve(address(calculator), 16_800 ether);
    calculator.inject(address(community), 16_800 ether);
    vm.stopPrank();

    vm.prank(worldAddress);
    pool.depositFromGame(user1, 1000);
    vm.warp(block.timestamp + 2 hours);
    (uint256 earned, uint256 prior) = _pendingCommunity(user1, second);
    assertGt(earned, 0);
    assertEq(prior, 0);
    vm.prank(worldAddress);
    pool.depositFromGame(second, 1000);
    (uint256 afterJoin, uint256 newUser) = _pendingCommunity(user1, second);
    assertEq(afterJoin, earned);
    assertEq(newUser, 0);

    vm.warp(block.timestamp + 2 hours);
    (uint256 beforeTopUp, uint256 otherEarned) = _pendingCommunity(user1, second);
    assertGt(otherEarned, 0);
    assertEq(beforeTopUp, earned + otherEarned);
    vm.prank(worldAddress);
    pool.depositFromGame(user1, 3000);
    (uint256 afterTopUp, uint256 otherAfter) = _pendingCommunity(user1, second);
    assertEq(afterTopUp, beforeTopUp);
    assertEq(otherAfter, otherEarned);

    address[] memory pools = new address[](1);
    pools[0] = address(pool);
    uint256 balance = dfsToken.balanceOf(user1);
    vm.prank(user1);
    community.withdrawPoolsRewards(pools);
    assertEq(dfsToken.balanceOf(user1) - balance, beforeTopUp);
    (uint256 claimed, uint256 stillOwed) = _pendingCommunity(user1, second);
    assertEq(claimed, 0);
    assertEq(stillOwed, otherEarned);
  }

  function testEmptyPoolInjectsOnlyCommunity() public {
    uint256 beforeBalance = dfsToken.balanceOf(address(community));
    vm.startPrank(user1);
    dfsToken.approve(_buySilverSystem(), 34_000 ether);
    IWorld(worldAddress).df__buySilver(planetHash, 0, 1_000_000 ether, block.timestamp + 300);
    vm.stopPrank();
    assertEq(calculator.totalInjected(address(community)), 34_000 ether);
    assertEq(dfsToken.balanceOf(address(community)) - beforeBalance, 34_000 ether);
    assertEq(dfsToken.balanceOf(address(pool)), 0);
    assertEq(dfsToken.balanceOf(_burnAddress()), 0);
    vm.prank(user1);
    IWorld(worldAddress).df__withdrawSilver(ripHash, 300_000_000);
    assertEq(pool.getPendingExternalRewards(user1), 0);
  }

  // ─── Test: Full flow withdraw → buySilver → claimRewards ───

  function test_fullFlow_withdraw_buySilver_claimRewards() public {
    // Step 1: user1 withdraws → stakes in pool
    vm.prank(user1);
    IWorld(worldAddress).df__withdrawSilver(ripHash, 300_000_000);
    assertEq(pool.getUserStakedAmount(user1), 300_000_000, "user1 staked");

    // Step 2: user1 buys silver → injects rewards
    vm.startPrank(user1);
    dfsToken.approve(_buySilverSystem(), 34_000 ether);
    IWorld(worldAddress).df__buySilver(planetHash, 0, 1_000_000 ether, block.timestamp + 300);
    vm.stopPrank();

    // Step 3: user1 claims external rewards
    uint256 balBefore = dfsToken.balanceOf(user1);
    vm.prank(user1);
    pool.claimExternalRewards();
    uint256 balAfter = dfsToken.balanceOf(user1);

    // 注入只剩一半。份额累加用整数除法，这个质押量下会少 1 wei。
    assertEq(balAfter - balBefore, 17_000 ether - 1, "user1 should claim the injected rewards");
    assertEq(pool.getPendingExternalRewards(user1), 0, "no pending after claim");
  }

  // ─── Test: Multi-tier buySilver ───

  function test_buySilver_allTiers() public {
    // Seed stakers
    vm.prank(user1);
    IWorld(worldAddress).df__withdrawSilver(ripHash, 300_000_000);

    // 这颗太空 5 级行星已有 50000 页面银，上限 62500，只剩 20% 这一档放得下。
    vm.startPrank(user1);
    dfsToken.approve(_buySilverSystem(), type(uint256).max);
    IWorld(worldAddress).df__buySilver(planetHash, 0, 1_000_000 ether, block.timestamp + 300);
    vm.stopPrank();

    assertEq(dfsToken.balanceOf(address(pool)), 17_000 ether, "pool should hold half of the 20% pack");
  }

  function testOwnerCanBindOnce() public {
    vm.prank(admin);
    DFXStarConfig.setScoreStakingPool(address(0));
    vm.prank(user1);
    vm.expectRevert();
    IWorld(worldAddress).df__bindScorePool(address(pool));
    vm.startPrank(admin);
    IWorld(worldAddress).df__bindScorePool(address(pool));
    assertEq(DFXStarConfig.getScoreStakingPool(), address(pool));
    vm.expectRevert(Errors.ScorePoolAlreadyBound.selector);
    IWorld(worldAddress).df__bindScorePool(address(pool));
    vm.stopPrank();
  }

  function test_secondPoolSameWorldReverts() public {
    uint16[] memory ratios = new uint16[](2);
    ratios[0] = 10000;
    ratios[1] = 0;
    vm.expectRevert("World already bound");
    community.adminAddPool("Again", ratios, address(dfxFactory), abi.encode(worldAddress));
  }

  function test_depositRejectsNonWorld() public {
    vm.prank(user1);
    vm.expectRevert("Not world");
    pool.depositFromGame(user1, 1);
  }

  function test_setConfig_rejectsMissingPoolCode() public {
    vm.startPrank(admin);
    DFXStarConfig.setScoreStakingPool(address(0));
    vm.expectRevert(Errors.DFXStarPoolNotConfigured.selector);
    IWorld(worldAddress).df__setDFXStarConfig(user2, address(dfsToken), address(dfxFactory), address(community), worldAddress);
    vm.stopPrank();
    assertEq(DFXStarConfig.getScoreStakingPool(), address(0));
  }

  function test_setConfig_rejectsWrongFactory() public {
    vm.prank(admin);
    vm.expectRevert(Errors.ScorePoolFactoryMismatch.selector);
    IWorld(worldAddress).df__setDFXStarConfig(
      address(pool), address(dfsToken), address(communityFactory), address(community), worldAddress
    );
    assertEq(DFXStarConfig.getStakingFactory(), address(dfxFactory));
  }

  function test_bindScorePool_checksReverseMappingAndKeepsBurnRate() public {
    vm.startPrank(admin);
    DFXStarConfig.setScoreStakingPool(address(0));
    vm.mockCall(address(dfxFactory), abi.encodeWithSignature("poolOfWorld(address)", worldAddress), abi.encode(user2));
    vm.expectRevert(Errors.ScorePoolFactoryMismatch.selector);
    IWorld(worldAddress).df__bindScorePool(address(pool));
    assertEq(DFXStarConfig.getScoreStakingPool(), address(0));
    vm.clearMockedCalls();
    IWorld(worldAddress).df__bindScorePool(address(pool));
    assertEq(DFXStarConfig.getScoreStakingPool(), address(pool));
    assertEq(DFXStarConfig.getBurnBps(), 5000);
    vm.expectRevert(Errors.ScorePoolAlreadyBound.selector);
    IWorld(worldAddress).df__bindScorePool(address(pool));
    vm.stopPrank();
  }

  function test_bindScorePool_rejectsInactivePool() public {
    vm.startPrank(admin);
    DFXStarConfig.setScoreStakingPool(address(0));
    vm.mockCall(address(community), abi.encodeWithSignature("poolActived(address)", address(pool)), abi.encode(false));
    vm.expectRevert(Errors.ScorePoolCommunityMismatch.selector);
    IWorld(worldAddress).df__bindScorePool(address(pool));
    assertEq(DFXStarConfig.getScoreStakingPool(), address(0));
    vm.stopPrank();
  }

  function test_setConfig_rejectsAnotherLivePool() public {
    vm.prank(admin);
    vm.expectRevert(Errors.ScorePoolAlreadyBound.selector);
    IWorld(worldAddress).df__setDFXStarConfig(
      address(1),
      address(dfsToken),
      address(dfxFactory),
      address(community),
      worldAddress
    );
  }

  function test_setConfig_rejectsForeignWorld() public {
    address other = address(pool);
    vm.mockCall(other, abi.encodeWithSignature("world()"), abi.encode(user2));

    vm.startPrank(admin);
    DFXStarConfig.set(address(0), address(dfsToken), address(dfxFactory), address(community), worldAddress, 5000);
    vm.expectRevert(Errors.ScorePoolWorldMismatch.selector);
    IWorld(worldAddress).df__setDFXStarConfig(
      other,
      address(dfsToken),
      address(dfxFactory),
      address(community),
      worldAddress
    );
    vm.stopPrank();
  }

  function test_setConfig_acceptsBoundPoolOnce() public {
    vm.startPrank(admin);
    DFXStarConfig.set(address(0), address(0), address(0), address(0), address(0), 0);
    IWorld(worldAddress).df__updateSilverBurnBps(2_500);
    IWorld(worldAddress).df__setDFXStarConfig(
      address(pool),
      address(dfsToken),
      address(dfxFactory),
      address(community),
      worldAddress
    );
    vm.stopPrank();
    assertEq(DFXStarConfig.getScoreStakingPool(), address(pool));
    assertEq(DFXStarConfig.getPaymentToken(), community.getCommunityToken());
    assertEq(DFXStarConfig.getBurnBps(), 2_500);
  }

  function test_setConfig_acceptsMatchingPaymentTokenBeforePoolBinding() public {
    address spender = _buySilverSystem();
    vm.startPrank(admin);
    DFXStarConfig.set(address(0), address(0), address(0), address(0), address(0), 0);
    IWorld(worldAddress).df__setDFXStarConfig(
      address(0),
      address(dfsToken),
      address(dfxFactory),
      address(community),
      spender
    );
    vm.stopPrank();

    assertEq(DFXStarConfig.getScoreStakingPool(), address(0));
    assertEq(DFXStarConfig.getPaymentToken(), community.getCommunityToken());
    assertEq(DFXStarConfig.getCommunity(), address(community));
  }

  function test_setConfig_rejectsPaymentTokenThatDoesNotMatchCommunity() public {
    address otherToken = address(new TestDFS("Other test token", "OTHER", 0));
    address spender = _buySilverSystem();
    vm.prank(admin);
    vm.expectRevert(Errors.PaymentTokenCommunityMismatch.selector);
    IWorld(worldAddress).df__setDFXStarConfig(
      address(pool),
      otherToken,
      address(dfxFactory),
      address(community),
      spender
    );

    assertEq(DFXStarConfig.getPaymentToken(), address(dfsToken));
    assertEq(DFXStarConfig.getCommunity(), address(community));
    assertEq(DFXStarConfig.getBuySilverSystem(), address(this));
  }

  function test_setConfig_rejectsPaymentTokenWithoutCommunityContract() public {
    address spender = _buySilverSystem();
    address noCodeCommunity = makeAddr("community without code");

    vm.startPrank(admin);
    vm.expectRevert(Errors.DFXStarCommunityNotConfigured.selector);
    IWorld(worldAddress).df__setDFXStarConfig(
      address(pool),
      address(dfsToken),
      address(dfxFactory),
      address(0),
      spender
    );
    vm.expectRevert(Errors.DFXStarCommunityNotConfigured.selector);
    IWorld(worldAddress).df__setDFXStarConfig(
      address(pool),
      address(dfsToken),
      address(dfxFactory),
      noCodeCommunity,
      spender
    );
    vm.stopPrank();
  }

  function test_setConfig_rejectsDifferentPoolCommunityEvenWithMatchingToken() public {
    bytes memory policy = "";
    address otherCommunity = communityFactory.createCommunity(
      false,
      address(dfsToken),
      address(0),
      bytes(""),
      address(calculator),
      policy
    );
    address spender = _buySilverSystem();

    vm.prank(admin);
    vm.expectRevert(Errors.ScorePoolCommunityMismatch.selector);
    IWorld(worldAddress).df__setDFXStarConfig(
      address(pool),
      address(dfsToken),
      address(dfxFactory),
      otherCommunity,
      spender
    );

    assertEq(DFXStarConfig.getCommunity(), address(community));
  }

  function test_setConfig_acceptsDisabledPaymentToken() public {
    address spender = _buySilverSystem();
    vm.prank(admin);
    IWorld(worldAddress).df__setDFXStarConfig(address(pool), address(0), address(dfxFactory), address(0), spender);

    assertEq(DFXStarConfig.getPaymentToken(), address(0));
    assertEq(DFXStarConfig.getScoreStakingPool(), address(pool));
  }

  // ─── Helpers ───

  function _burnAddress() internal pure returns (address) {
    return 0x000000000000000000000000000000000000dEaD;
  }

  function _buySilverSystem() internal view returns (address) {
    return Systems.getSystem(WorldResourceIdLib.encode("sy", "df", "BuySilverSystem"));
  }

  function communityAddr() internal view returns (address) {
    return address(community);
  }

  function _encodePolicy(uint256 start, uint256 stop, uint256 amount) internal pure returns (bytes memory) {
    bytes memory policy = new bytes(97);
    policy[0] = bytes1(uint8(1));
    bytes32 startB = bytes32(start);
    bytes32 stopB = bytes32(stop);
    bytes32 amountB = bytes32(amount);
    for (uint256 i = 0; i < 32; i++) {
      policy[1 + i] = startB[i];
      policy[33 + i] = stopB[i];
      policy[65 + i] = amountB[i];
    }
    return policy;
  }
}
