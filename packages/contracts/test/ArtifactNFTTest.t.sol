// SPDX-License-Identifier: MIT
pragma solidity >=0.8.24;

import "forge-std/Test.sol";
import { WorldResourceIdLib } from "@latticexyz/world/src/WorldResourceId.sol";
import { Systems } from "@latticexyz/world/src/codegen/tables/Systems.sol";
import { RESOURCE_SYSTEM } from "@latticexyz/world/src/worldResourceTypes.sol";

import { Move, Ticker, ArtifactExit } from "codegen/index.sol";
import { MaterialMove } from "libraries/Material.sol";
import { Biome, ArtifactRarity } from "codegen/common.sol";
import { BaseTest } from "./BaseTest.t.sol";
import { IWorld } from "../src/codegen/world/IWorld.sol";
import { Planet as PlanetTable, ProspectedPlanet, PlanetArtifact, ArtifactOwner, Round } from "../src/codegen/index.sol";
import { Counter, Artifact as ArtifactTable, ArtifactData, PlanetConstants } from "../src/codegen/index.sol";
import { Errors } from "../src/interfaces/errors.sol";
import { Proof } from "../src/lib/SnarkProof.sol";
import { BiomebaseInput, MoveInput } from "../src/lib/VerificationInput.sol";
import { Planet } from "../src/lib/Planet.sol";
import { PlanetType, SpaceType, ArtifactStatus, PlanetFlagType } from "../src/codegen/common.sol";
import { Artifact, ArtifactLib } from "../src/lib/Artifact.sol";
import { TempConfigSet } from "../src/codegen/index.sol";
import { ArtifactPortalSystem } from "../src/systems/ArtifactPortalSystem.sol";
import { ArtifactNFT } from "../src/tokens/ArtifactNFT.sol";
import { IArtifactNFT } from "../src/tokens/IArtifactNFT.sol";
import { ArtifactNFT as ArtifactNFTTable } from "../src/codegen/tables/ArtifactNFT.sol";

import { ArtifactMarket } from "../src/tokens/ArtifactMarket.sol";
import { ERC20 } from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract MarketToken is ERC20 {
  constructor(address buyer) ERC20("AIPRO", "AIPRO") {
    _mint(buyer, 1000 ether);
  }
}

contract ArtifactNFTTest is BaseTest {
  function _market() private returns (ArtifactMarket m, MarketToken token) {
    token = new MarketToken(user2);
    vm.prank(admin);
    nft.createMarket(address(token));
    m = nft.market();
    vm.prank(portalSystem);
    nft.mint(user1, 42, 6, 5, 1);
    vm.startPrank(user1);
    nft.approve(address(m), 42);
    vm.expectRevert(ArtifactNFT.UseMarketListing.selector);
    nft.transferFrom(user1, address(m), 42);
    vm.expectRevert(ArtifactMarket.InvalidPrice.selector);
    m.list(42, 101);
    m.list(42, 1000 ether);
    vm.stopPrank();
  }

  function testSaleAndCooldownSurviveOwnershipChanges() public {
    (ArtifactMarket m, MarketToken token) = _market();
    assertEq(nft.ownerOf(42), address(m));
    assertEq(m.listingAt(0), 42);
    uint256 until = block.timestamp + 2 hours;
    assertEq(nft.depositAvailableAt(42), until);
    vm.startPrank(user2);
    vm.expectRevert(ArtifactMarket.NotOwner.selector);
    m.cancel(42);
    vm.expectRevert(ArtifactMarket.StaleListing.selector);
    m.buy(42, 999 ether, 1);
    token.approve(address(m), 990 ether);
    vm.expectRevert();
    m.buy(42, 1000 ether, 1);
    assertEq(token.balanceOf(user1), 0);
    token.approve(address(m), 1000 ether);
    m.buy(42, 1000 ether, 1);
    assertEq(m.listingCount(), 0);
    assertEq(nft.ownerOf(42), user2);
    assertEq(token.balanceOf(user1), 950 ether);
    assertEq(token.balanceOf(m.BURN()), 50 ether);
    assertEq(m.totalBurned(), 50 ether);
    assertEq(token.balanceOf(user2), 0);
    nft.approve(portalSystem, 42);
    vm.stopPrank();
    vm.warp(until - 1);
    vm.startPrank(portalSystem);
    vm.expectRevert(abi.encodeWithSelector(ArtifactNFT.DepositCoolingDown.selector, until));
    nft.depositFrom(worldAddress, 42, user2);
    vm.warp(until);
    nft.depositFrom(worldAddress, 42, user2);
    vm.stopPrank();
    vm.prank(worldAddress);
    nft.transferFrom(worldAddress, user1, 42);
    assertEq(nft.depositAvailableAt(42), until + 2 hours);
  }

  function testOnlyGameOwnerCanChangeMarketBurn() public {
    (ArtifactMarket m,) = _market();
    assertEq(m.owner(),admin);
    assertEq(m.burnBps(),500);
    vm.prank(user1);
    vm.expectRevert(ArtifactMarket.NotGameOwner.selector);
    m.setBurnBps(0);
    vm.prank(admin);
    vm.expectRevert(ArtifactMarket.InvalidBurnBps.selector);
    m.setBurnBps(10001);
    assertEq(m.burnBps(),500);
  }

  function _settleExistingListing(uint16 rate) private {
    (ArtifactMarket m,MarketToken token) = _market();
    vm.prank(admin);
    m.setBurnBps(rate);
    vm.startPrank(user2);
    token.approve(address(m),1000 ether);
    m.buy(42,1000 ether,1);
    vm.stopPrank();
    uint256 burned=1000 ether*uint256(rate)/10000;
    assertEq(token.balanceOf(user1),1000 ether-burned);
    assertEq(token.balanceOf(m.BURN()),burned);
    assertEq(m.totalBurned(),burned);
    assertEq(nft.ownerOf(42),user2);
  }

  function testOldListingUsesLiveBurnRate() public { _settleExistingListing(723); }
  function testZeroMarketBurn() public { _settleExistingListing(0); }
  function testFullMarketBurn() public { _settleExistingListing(10000); }

  function testCancelEvenAfterSeasonAndRejectRelist() public {
    (ArtifactMarket m,) = _market();
    vm.startPrank(admin);
    vm.expectRevert(ArtifactNFT.WorldAlreadyBound.selector);
    nft.setDF(1, address(m));
    IWorld(worldAddress).df__endGame();
    vm.stopPrank();
    vm.startPrank(user1);
    m.cancel(42);
    assertEq(nft.ownerOf(42), user1);
    nft.approve(address(m), 42);
    m.list(42, 1000 ether);
    vm.stopPrank();
    vm.prank(user2);
    vm.expectRevert(ArtifactMarket.StaleListing.selector);
    m.buy(42, 1000 ether, 1);
    assertEq(nft.depositDelay(1), 300);
    assertEq(nft.depositDelay(2), 900);
    assertEq(nft.depositDelay(3), 1800);
    assertEq(nft.depositDelay(4), 3600);
    assertEq(nft.depositDelay(5), 7200);
  }

  ArtifactNFT nft;
  address portalSystem;

  bytes16 constant ARTIFACT_PORTAL_SYSTEM_NAME = "ArtifactPortalSy";

  function setUp() public virtual override {
    super.setUp();
    vm.startPrank(admin);
    // set round number 0
    Round.set(0);
    // skip snark check
    TempConfigSet.setSkipProofCheck(true);
    IWorld(worldAddress).df__unpause();
    IWorld(worldAddress).df__createPlanet(1, address(1), 0, 1, PlanetType.FOUNDRY, SpaceType.NEBULA, 300000, 10000, 0);
    IWorld(worldAddress).df__createPlanet(2, address(2), 0, 1, PlanetType.FOUNDRY, SpaceType.NEBULA, 300000, 10000, 0);

    // deploy nft
    nft = new ArtifactNFT();
    nft.setDF(0, worldAddress);

    ArtifactNFTTable.set(address(nft));
    vm.stopPrank();
    portalSystem = Systems.getSystem(
      WorldResourceIdLib.encode({ typeId: RESOURCE_SYSTEM, namespace: DF_NAMESPACE, name: ARTIFACT_PORTAL_SYSTEM_NAME })
    );
  }

  function testRegressionPortalRejectsNonWorldCaller() public {
    vm.expectRevert(ArtifactPortalSystem.UntrustedArtifactWorld.selector);
    ArtifactPortalSystem(portalSystem).withdrawArtifact(1, 1);
  }

  function testRegressionPortalRejectsNonWorldDeposit() public {
    vm.expectRevert(ArtifactPortalSystem.UntrustedArtifactWorld.selector);
    ArtifactPortalSystem(portalSystem).depositArtifact(1, 1);
  }

  function testMint() public {
    vm.expectRevert("mint: not artifact portal system");
    nft.mint(address(1), 1, 1, 1, 1);

    vm.roll(1000);
    vm.prank(address(1));
    IWorld(worldAddress).df__prospectPlanet(1);

    Proof memory proof;
    BiomebaseInput memory input;
    input.planetHash = 1;

    vm.roll(1100);
    vm.prank(address(1));
    IWorld(worldAddress).df__findingArtifact(proof, input);
    uint256 artifact = PlanetArtifact.getArtifacts(bytes32(uint256(1)));
    assertEq(artifact, 1);

    vm.prank(address(1));
    vm.expectRevert(Errors.InvalidPlanetType.selector);
    IWorld(worldAddress).df__withdrawArtifact(1, 1);

    vm.prank(admin);
    PlanetConstants.setPlanetType(bytes32(uint256(1)), PlanetType.SPACETIME_RIP);

    vm.prank(address(2));
    vm.expectRevert(Errors.NotPlanetOwner.selector);
    IWorld(worldAddress).df__withdrawArtifact(1, 1);

    vm.prank(admin);
    ArtifactTable.setStatus(uint32(1), ArtifactStatus.CHARGING);
    vm.prank(address(1));
    vm.expectRevert(Errors.ArtifactInUse.selector);
    IWorld(worldAddress).df__withdrawArtifact(1, 1);

    vm.prank(admin);
    ArtifactTable.setStatus(uint32(1), ArtifactStatus.DEFAULT);

    vm.prank(address(1));
    vm.expectRevert(Errors.ArtifactRarityTooHigh.selector);
    IWorld(worldAddress).df__withdrawArtifact(1, 1);

    vm.prank(admin);
    PlanetConstants.setLevel(bytes32(uint256(1)), 6);
    vm.prank(address(1));
    IWorld(worldAddress).df__withdrawArtifact(1, 1);
    assertEq(nft.ownerOf(1), address(1));
    artifact = PlanetArtifact.getArtifacts(bytes32(uint256(1)));
    assertEq(artifact, 0);
    assertEq(ArtifactOwner.get(uint32(1)), bytes32(0));
  }

  function testDeposit() public {
    // mint artifact nft
    vm.roll(1000);
    vm.prank(address(1));
    IWorld(worldAddress).df__prospectPlanet(1);
    Proof memory proof;
    BiomebaseInput memory input;
    input.planetHash = 1;
    vm.roll(1100);
    vm.prank(address(1));
    IWorld(worldAddress).df__findingArtifact(proof, input);
    vm.prank(admin);
    PlanetConstants.setPlanetType(bytes32(uint256(1)), PlanetType.SPACETIME_RIP);
    vm.prank(admin);
    PlanetConstants.setLevel(bytes32(uint256(1)), 6);
    vm.prank(address(1));
    IWorld(worldAddress).df__withdrawArtifact(1, 1);

    // deposit artifact nft
    vm.roll(1200);
    vm.expectRevert("depositFrom: to non-df address");
    nft.depositFrom(address(2), 1, address(1));
    vm.expectRevert("depositFrom: not artifact portal system");
    nft.depositFrom(worldAddress, 1, address(1));
    vm.warp(nft.depositAvailableAt(1));
    vm.prank(address(1));
    vm.expectRevert();
    IWorld(worldAddress).df__depositArtifact(1, 1);
    assertEq(nft.ownerOf(1), user1);
    vm.prank(user1);
    nft.approve(portalSystem, 1);
    vm.prank(address(1));
    IWorld(worldAddress).df__depositArtifact(1, 1);
    assertEq(nft.ownerOf(1), worldAddress);
    assertEq(PlanetArtifact.getArtifacts(bytes32(uint256(1))), 1);
    assertEq(ArtifactOwner.get(uint32(1)), bytes32(uint256(1)));

    // withdraw artifact nft
    vm.roll(1300);
    vm.prank(address(1));
    IWorld(worldAddress).df__withdrawArtifact(1, 1);
    assertEq(nft.ownerOf(1), address(1));
    assertEq(PlanetArtifact.getArtifacts(bytes32(uint256(1))), 0);
    assertEq(ArtifactOwner.get(uint32(1)), bytes32(0));
  }

  function _setArtifact(uint256 planet, uint32 id, ArtifactStatus status) private {
    vm.startPrank(admin);
    ArtifactTable.set(id, 5, ArtifactRarity.COMMON, Biome.OCEAN, status, 0, 0, 0);
    ArtifactOwner.set(id, bytes32(planet));
    PlanetArtifact.set(bytes32(planet), uint256(id));
    vm.stopPrank();
  }

  function _launchArtifact() private returns (uint64 arrival) {
    _setArtifact(1, 1, ArtifactStatus.DEFAULT);
    Proof memory proof;
    MoveInput memory input;
    input.fromPlanetHash = 1;
    input.toPlanetHash = 2;
    input.distance = 80;
    vm.prank(user1);
    IWorld(worldAddress).df__move(proof, input, 100000, 0, 1, new MaterialMove[](0));
    arrival = Move.getArrivalTick(bytes32(uint256(2)), 0);
    assertGt(arrival, Ticker.getTickNumber());
  }

  function testFinalArtifactInFlightBelongsToCaptain() public {
    IWorld world = IWorld(worldAddress);
    _launchArtifact();
    vm.prank(admin);
    world.df__endGame();
    vm.warp(block.timestamp + 10 days);
    assertEq(world.df__finalArtifactOwner(2, 1), user1);
    assertEq(world.df__finalArtifactOwner(1, 1), address(0));
    vm.prank(user2);
    vm.expectRevert(Errors.NotArtifactOwner.selector);
    world.df__withdrawArtifact(2, 1);
    vm.prank(user1);
    world.df__withdrawArtifact(2, 1);
    assertEq(nft.ownerOf(1), user1);
    assertEq(ArtifactExit.get(1), user1);
    vm.prank(user1);
    vm.expectRevert(ArtifactPortalSystem.ArtifactAlreadyClaimed.selector);
    world.df__withdrawArtifact(2, 1);
  }

  function testFinalArtifactArrivingAtCutoffBelongsToPlanetOwner() public {
    IWorld world = IWorld(worldAddress);
    uint64 arrival = _launchArtifact();
    vm.warp(block.timestamp + arrival - Ticker.getTickNumber());
    vm.prank(admin);
    world.df__endGame();
    assertEq(Ticker.getTickNumber(), arrival);
    assertEq(world.df__finalArtifactOwner(2, 1), user2);
    vm.prank(user2);
    world.df__withdrawArtifact(2, 1);
    assertEq(nft.ownerOf(1), user2);
    assertEq(world.df__finalArtifactOwner(2, 1), address(0));
  }

  function testEndReleasesStoredActiveArtifactEvenDuringWithdrawalPause() public {
    IWorld world = IWorld(worldAddress);
    _setArtifact(1, 1, ArtifactStatus.DEFAULT);
    vm.startPrank(admin);
    PlanetConstants.setPlanetType(bytes32(uint256(1)), PlanetType.SPACETIME_RIP);
    PlanetConstants.setLevel(bytes32(uint256(1)), 6);
    vm.stopPrank();
    vm.startPrank(user1);
    world.df__withdrawArtifact(1, 1);
    vm.expectRevert(ArtifactNFT.UseArtifactPortal.selector);
    nft.transferFrom(user1, worldAddress, 1);
    nft.approve(portalSystem, 1);
    vm.warp(nft.depositAvailableAt(1));
    world.df__depositArtifact(1, 1);
    vm.stopPrank();
    vm.startPrank(admin);
    ArtifactTable.setStatus(1, ArtifactStatus.ACTIVE);
    world.df__disableArtifactWithdrawal();
    vm.expectRevert(ArtifactNFT.WorldAlreadyBound.selector);
    nft.setDF(0, worldAddress);
    world.df__endGame();
    vm.stopPrank();
    vm.prank(user1);
    world.df__withdrawArtifact(1, 1);
    assertEq(nft.ownerOf(1), user1);
    assertEq(nft.totalSupply(), 1);
    vm.prank(user1);
    vm.expectRevert();
    world.df__depositArtifact(1, 1);
  }

  function testFinalArtifactsRemainOnFrozenBoardAndCannotBeClaimedTwice() public {
    IWorld world = IWorld(worldAddress);
    _setArtifact(1, 5, ArtifactStatus.CHARGING);
    _setArtifact(2, 6, ArtifactStatus.BROKEN);
    vm.prank(user1);
    vm.expectRevert(Errors.ExistingArtifact.selector);
    world.df__clearJunk(1);
    vm.prank(admin);
    world.df__endGame();
    assertEq(world.df__finalArtifactOwner(2, 6), address(0));
    vm.prank(user1);
    world.df__withdrawArtifact(1, 5);
    assertEq(nft.ownerOf(5), user1);
    assertEq(PlanetArtifact.getArtifacts(bytes32(uint256(1))), 5);
    assertEq(world.df__finalArtifactOwner(1, 5), address(0));
  }

  function testDisableNFTMinting() public {
    // mint artifact nft
    vm.roll(1000);
    vm.prank(address(1));
    IWorld(worldAddress).df__prospectPlanet(1);
    Proof memory proof;
    BiomebaseInput memory input;
    input.planetHash = 1;
    vm.roll(1100);
    vm.prank(address(1));
    IWorld(worldAddress).df__findingArtifact(proof, input);
    vm.prank(admin);
    PlanetConstants.setPlanetType(bytes32(uint256(1)), PlanetType.SPACETIME_RIP);
    vm.prank(admin);
    PlanetConstants.setLevel(bytes32(uint256(1)), 6);

    // disable nft minting
    vm.prank(admin);
    IWorld(worldAddress).df__disableArtifactWithdrawal();
    vm.prank(address(1));
    vm.expectRevert(Errors.ArtifactWithdrawalDisabled.selector);
    IWorld(worldAddress).df__withdrawArtifact(1, 1);
  }
}
