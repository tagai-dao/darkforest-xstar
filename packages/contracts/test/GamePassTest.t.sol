// SPDX-License-Identifier: MIT
pragma solidity >=0.8.24;

import { ERC721 } from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import { WorldResourceIdLib } from "@latticexyz/world/src/WorldResourceId.sol";
import { IWorld } from "../src/codegen/world/IWorld.sol";
import { SnarkConfig, SnarkConfigData } from "codegen/tables/SnarkConfig.sol";
import { CommonLib } from "libraries/VerificationInput.sol";
import { AiproNftStake } from "../src/tokens/AiproNftStake.sol";
import { IBinanceHandle } from "../src/tokens/IBinanceHandle.sol";
import { GamePassNFT as GamePassNFTTable, Ticker, TempConfigSet, SpawnPlanet, PendingMove } from "../src/codegen/index.sol";
import { Proof } from "../src/lib/SnarkProof.sol";
import { MoveInput, SpawnInput } from "../src/lib/VerificationInput.sol";
import { MoveSystem } from "../src/systems/MoveSystem.sol";
import { MaterialMove } from "../src/lib/Material.sol";
import { Errors } from "../src/interfaces/errors.sol";
import { DFXStarConfig } from "codegen/index.sol";
import { MockDFXStarScoreStaking } from "./mocks/MockDFXStarScoreStaking.sol";
import { BaseTest } from "./BaseTest.t.sol";

contract TestAiproNft is ERC721 {
  uint256 public nextId = 1;

  constructor() ERC721("AIPRO", "AIPRO") {}

  function mint(address to) external returns (uint256 tokenId) {
    tokenId = nextId++;
    _mint(to, tokenId);
  }
}

contract TestHandleRegistry is IBinanceHandle {
  mapping(address => string) public handleOf;

  function setHandle(address who, string calldata handle) external {
    handleOf[who] = handle;
  }
}

contract GamePassTest is BaseTest {
  TestAiproNft nft;
  TestHandleRegistry handles;
  AiproNftStake locker;

  function setUp() public override {
    super.setUp();

    nft = new TestAiproNft();
    handles = new TestHandleRegistry();
    locker = new AiproNftStake(address(nft), address(handles), worldAddress);

    vm.prank(admin);
    GamePassNFTTable.set(address(locker));
    MockDFXStarScoreStaking pool = new MockDFXStarScoreStaking(worldAddress);
    vm.prank(admin);
    DFXStarConfig.setScoreStakingPool(address(pool));
  }

  function testRoundMapRejectsLegacyProofInputs() public view {
    SnarkConfigData memory map = SnarkConfig.get();
    assertEq(map.perlinLengthScale, 8192);
    assertEq(map.planetHashKey >> 48, 1);
    assertEq(map.spaceTypeKey >> 48, 2);
    assertEq(map.biomeBaseKey >> 48, 3);
    assertTrue(CommonLib.checkSnarkAndPerlinConfig(
      map.planetHashKey, map.spaceTypeKey, map.biomeBaseKey, map.perlinLengthScale, map.perlinMirrorX, map.perlinMirrorY
    ));
    assertFalse(CommonLib.checkSnarkAndPerlinConfig(map.planetHashKey, 0, 0, map.perlinLengthScale, 0, 0));
    assertFalse(CommonLib.checkSnarkAndPerlinConfig(20261119, 20261120, 20261121, 8192, 0, 0));
  }

  function testOpenWindowForRegistrationAndSpawn() public {
    IWorld world = IWorld(worldAddress);
    vm.prank(user1);
    vm.expectRevert(Errors.Paused.selector);
    world.df__registerPlayer("new", user1);
    vm.prank(admin);
    world.df__unpause();
    vm.prank(user1);
    world.df__registerPlayer("new", user1);
    vm.prank(admin);
    world.df__pause();
    Proof memory proof;
    SpawnInput memory input;
    vm.prank(user1);
    vm.expectRevert(Errors.Paused.selector);
    world.df__spawnPlayer(proof, input);
    vm.prank(user2);
    vm.expectRevert(Errors.Paused.selector);
    world.df__registerPlayer("later", user2);
  }

  function testWithdrawDuringPauseAndAfterEnd() public {
    IWorld world = IWorld(worldAddress);
    uint256 tokenId = _stake(user1);
    vm.startPrank(admin);
    if (Ticker.getPaused()) world.df__unpause();
    world.df__pause();
    vm.stopPrank();
    vm.prank(user1);
    vm.expectRevert();
    world.df__endGame();
    vm.prank(user1);
    locker.withdraw(tokenId);
    tokenId = _stake(user1);
    vm.prank(admin);
    world.df__endGame();
    vm.prank(user2);
    vm.expectRevert(AiproNftStake.NotStaker.selector);
    locker.withdraw(tokenId);
    assertTrue(world.df__gameEnded());
    vm.prank(admin);
    vm.expectRevert();
    world.df__unpause();
    vm.prank(user1);
    locker.withdraw(tokenId);
    assertEq(nft.ownerOf(tokenId), user1);
    vm.prank(user1);
    vm.expectRevert(AiproNftStake.RoundEnded.selector);
    locker.stake(tokenId, user2);
  }

  function testSecondTokenCannotStake() public {
    _stake(user1);
    uint256 second = nft.mint(user1);

    vm.startPrank(user1);
    nft.approve(address(locker), second);
    vm.expectRevert(AiproNftStake.PlayerAlreadyStaked.selector);
    locker.stake(second, user2);
    vm.stopPrank();
  }

  function testUnstakedPlayerCanRegisterSpawnAndMoveWithBurner() public {
    IWorld world = IWorld(worldAddress);

    address burner = makeAddr("game session wallet");
    vm.startPrank(admin);
    TempConfigSet.setSkipProofCheck(true);
    if (Ticker.getPaused()) {
      world.df__unpause();
    }
    vm.stopPrank();

    Proof memory proof;
    SpawnInput memory home;
    home.planetHash = 4194292 + 1;
    home.perlin = 1;
    home.radiusSquare = 80000 ** 2;
    vm.prank(burner);
    world.df__authorizeBurnerFor(user1);
    vm.startPrank(user1);
    world.df__tick();
    world.df__registerPlayer("staked-player", burner);
    world.df__spawnPlayer(proof, home);
    world.df__addJunk(home.planetHash, 0, proof);
    vm.stopPrank();

    assertEq(SpawnPlanet.get(user1), home.planetHash);
    assertEq(world.df__readPlanet(home.planetHash).addJunkTick, 1);

    MoveInput memory move;
    move.fromPlanetHash = home.planetHash;
    move.toPlanetHash = home.planetHash + 1;
    move.toPerlin = home.perlin;
    move.toRadiusSquare = home.radiusSquare;
    move.distance = 20;
    MaterialMove[] memory materials = new MaterialMove[](0);
    bytes memory moveCall = abi.encodeCall(MoveSystem.move, (proof, move, 15000, 0, 0, materials));

    vm.prank(user1);
    world.df__move(proof, move, 15000, 0, 0, materials);
    assertEq(PendingMove.getNumber(bytes32(move.toPlanetHash)), 1);

    vm.prank(burner);
    world.callFrom(user1, WorldResourceIdLib.encode("sy", "df", "MoveSystem"), moveCall);
    assertEq(PendingMove.getNumber(bytes32(move.toPlanetHash)), 2);

    vm.prank(admin);
    world.df__endGame();
    vm.expectRevert(bytes4(keccak256("GameAlreadyEnded()")));
    vm.prank(user1);
    world.df__move(proof, move, 15000, 0, 0, materials);

    vm.expectRevert(bytes4(keccak256("GameAlreadyEnded()")));
    vm.prank(burner);
    world.callFrom(user1, WorldResourceIdLib.encode("sy", "df", "MoveSystem"), moveCall);
  }

  function _stake(address player) internal returns (uint256 tokenId) {
    tokenId = nft.mint(player);

    vm.startPrank(player);
    nft.approve(address(locker), tokenId);
    locker.stake(tokenId, user2);
    vm.stopPrank();
  }
}
