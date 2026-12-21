// SPDX-License-Identifier: MIT
pragma solidity >=0.8.24;

import { MudTest } from "@latticexyz/world/test/MudTest.t.sol";
import { IWorld } from "codegen/world/IWorld.sol";
import { Artifact as ArtifactTable, ArtifactOwner, Counter, EntryFee, GamePassNFT, Move, PendingMove, PlanetArtifact, PlanetJunkOwner, PlanetOwner, RevealedPlanet, Round, SpawnPlanet, Ticker } from "codegen/index.sol";
import { ArtifactRarity, ArtifactStatus, Biome, PlanetStatus, PlanetType, SpaceType } from "codegen/common.sol";
import { SeasonProof } from "libraries/SeasonProof.sol";
import { Proof } from "libraries/SnarkProof.sol";
import { RevealInput, SpawnInput } from "libraries/VerificationInput.sol";
import { AiproNftStake } from "tokens/AiproNftStake.sol";
import { LocalAiproNft } from "tokens/LocalAiproNft.sol";
import { LocalHandleRegistry } from "tokens/LocalHandleRegistry.sol";
import { PinkBombSystem } from "modules/atfs/PinkBomb/PinkBombSystem.sol";
import { ARTIFACT_INDEX as PINK_BOMB_INDEX } from "modules/atfs/PinkBomb/constant.sol";
import { PinkBomb } from "modules/atfs/PinkBomb/tables/PinkBomb.sol";
import { _pinkBombTableId } from "modules/atfs/PinkBomb/utils.sol";
import { _artifactProxySystemId, _artifactIndexToNamespace } from "modules/atfs/utils.sol";

contract BlsSeasonE2E is MudTest {
  IWorld private world;
  address private constant ADMIN = 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266;
  address private constant PLAYER = 0x70997970C51812dc3A010C7d01b50e0d17dc79C8;
  address private constant BURNER = 0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC;
  string private fixture;
  uint256 private fee;

  function setUp() public override {
    string memory path = vm.envOr("DF_BLS_TEST_PROOFS", string(""));
    vm.skip(bytes(path).length == 0);
    super.setUp();
    require(block.chainid == 31337, "Local fixture only");
    world = IWorld(worldAddress);
    fixture = vm.readFile(path);
    assertEq(world.df__proofField(), SeasonProof.BLS_FIELD);
    fee = EntryFee.get();

    AiproNftStake locker = AiproNftStake(GamePassNFT.get());
    LocalAiproNft nft = LocalAiproNft(address(locker.nft()));
    vm.startPrank(ADMIN);
    LocalHandleRegistry(address(locker.handleRegistry())).setHandle(PLAYER, "e2e-bls");
    nft.paymentToken().transfer(PLAYER, nft.communityTokenPrice());
    world.df__unpause();
    vm.stopPrank();

    vm.startPrank(PLAYER);
    nft.paymentToken().approve(address(nft), nft.communityTokenPrice());
    uint256 tokenId = nft.mint{value: nft.nativePrice()}(0);
    nft.approve(address(locker), tokenId);
    locker.stake(tokenId);
    world.df__registerPlayer("bls-pilot", BURNER);
    vm.stopPrank();
  }

  function _proof(string memory name) private view returns (bytes memory, uint256[] memory signals) {
    string memory key = string.concat(".", name);
    string[] memory raw = vm.parseJsonStringArray(fixture, string.concat(key, ".signals"));
    signals = new uint256[](raw.length);
    for (uint256 i; i < raw.length; i++) signals[i] = vm.parseUint(raw[i]);
    return (vm.parseJsonBytes(fixture, string.concat(key, ".proof")), signals);
  }

  function _nine(uint256[] memory input) private pure returns (uint256[9] memory result) {
    require(input.length == result.length);
    for (uint256 i; i < result.length; i++) result[i] = input[i];
  }

  function _pay(bytes memory callData) private {
    (bool success, bytes memory result) = worldAddress.call{ value: fee }(callData);
    if (!success) assembly {
      revert(add(result, 32), mload(result))
    }
  }

  function _spawn() private returns (uint256 home) {
    (bytes memory proof, uint256[] memory input) = _proof("init");
    SpawnInput memory typed;
    typed.genFrom(_nine(input));
    Proof memory oldProof;
    assertFalse(world.df__verifySpawnProof(oldProof, typed));
    vm.prank(PLAYER);
    home = world.df__spawnPlayerBls(proof, _nine(input));
    assertEq(home, input[0]);
    assertGt(home, SeasonProof.BN254_FIELD / 16384);
    assertLt(home, SeasonProof.BLS_FIELD / 16384);
    assertEq(SpawnPlanet.get(PLAYER), home);
    assertEq(PlanetOwner.get(bytes32(home)), PLAYER);
  }

  function testBlsSpawnMoveAndReveal() public {
    uint256 home = _spawn();
    (bytes memory homeBiomeProof, uint256[] memory homeBiomeSignals) = _proof("biomebaseHome");
    vm.prank(PLAYER);
    _pay(abi.encodeCall(world.df__addJunkBls, (home, homeBiomeSignals[1], homeBiomeProof)));

    (bytes memory proof, uint256[] memory input) = _proof("move");
    uint256[11] memory signals;
    for (uint256 i; i < signals.length; i++) signals[i] = input[i];
    uint256 target = signals[1];

    vm.startPrank(PLAYER);
    signals[4] -= 1;
    bytes memory emptyCargo = abi.encode(new uint256[](0));
    (bool approved, ) = worldAddress.call{ value: fee }(
      abi.encodeCall(world.df__moveBls, (proof, signals, 30000, 0, 0, 0, emptyCargo))
    );
    assertFalse(approved);
    signals[4] += 1;
    _pay(abi.encodeCall(world.df__moveBls, (proof, signals, 30000, 0, 0, 0, emptyCargo)));
    vm.stopPrank();
    assertEq(PendingMove.getNumber(bytes32(target)), 1);
    assertEq(Move.getFrom(bytes32(target), 0), bytes32(home));

    (proof, input) = _proof("revealHome");
    vm.prank(PLAYER);
    _pay(abi.encodeCall(world.df__revealLocationBls, (proof, _nine(input))));
    assertEq(RevealedPlanet.getX(bytes32(home)), int32(SeasonProof.coordinate(input[2])));
    assertEq(RevealedPlanet.getY(bytes32(home)), int32(SeasonProof.coordinate(input[3])));
    assertLt(RevealedPlanet.getY(bytes32(home)), 0);
  }

  function testBlsFindArtifactAndRegisterJunk() public {
    _spawn();
    (bytes memory proof, uint256[] memory signals) = _proof("biomebase");
    uint256 target = signals[0];

    // Fix the planet class so the fixture always exercises the foundry rules.
    vm.prank(ADMIN);
    world.df__createPlanet(target, PLAYER, 14, 4, PlanetType.FOUNDRY, SpaceType.NEBULA, 300000, 0, 0);
    vm.prank(PLAYER);
    _pay(abi.encodeCall(world.df__addJunkBls, (target, signals[1], proof)));
    assertEq(PlanetJunkOwner.get(bytes32(target)), PLAYER);
    vm.prank(PLAYER);
    _pay(abi.encodeCall(world.df__prospectPlanet, (target)));
    vm.roll(block.number + 2);
    uint256[7] memory input;
    for (uint256 i; i < input.length; i++) input[i] = signals[i];
    vm.prank(PLAYER);
    _pay(abi.encodeCall(world.df__findArtifactBls, (proof, input)));
    assertEq(Counter.getArtifact(), 1);
    uint32 artifactId = (uint32(Round.get()) << 24) | 1;
    assertEq(PlanetArtifact.getArtifacts(bytes32(target)), artifactId);
    assertEq(ArtifactOwner.get(artifactId), bytes32(target));
  }

  function testBlsPinkBombChargeActivateAndDestroy() public {
    (bytes memory homeProof, uint256[] memory homeSignals) = _proof("revealHome");
    (bytes memory targetProof, uint256[] memory targetSignals) = _proof("revealTarget");
    RevealInput memory home;
    RevealInput memory target;
    home.genFrom(_nine(homeSignals));
    target.genFrom(_nine(targetSignals));

    vm.startPrank(ADMIN);
    world.df__createPlanet(home.planetHash, PLAYER, uint8(home.perlin), 4, PlanetType.PLANET, SpaceType.NEBULA, 300000, 0, 0);
    world.df__createPlanet(target.planetHash, PLAYER, uint8(target.perlin), 4, PlanetType.PLANET, SpaceType.NEBULA, 300000, 0, 0);
    Counter.setArtifact(1);
    PlanetArtifact.set(bytes32(home.planetHash), 1);
    ArtifactOwner.set(1, bytes32(home.planetHash));
    ArtifactTable.set(1, PINK_BOMB_INDEX, ArtifactRarity.COMMON, Biome.CORRUPTED, ArtifactStatus.DEFAULT, 0, 0, 0);
    vm.stopPrank();

    vm.prank(PLAYER);
    _pay(abi.encodeCall(world.df__chargeArtifact, (home.planetHash, 1, abi.encode(targetProof, target))));
    assertEq(RevealedPlanet.getY(bytes32(target.planetHash)), int32(SeasonProof.coordinate(target.y)));
    vm.warp(block.timestamp + world.df__readArtifact(1).charge / Ticker.getTickRate() + 1);
    vm.prank(PLAYER);
    _pay(abi.encodeCall(world.df__activateArtifact, (home.planetHash, 1, abi.encode(homeProof, home))));
    bytes14 namespace = _artifactIndexToNamespace(PINK_BOMB_INDEX);
    uint256 arrival = PinkBomb.getArrivalTick(_pinkBombTableId(namespace), 1);
    vm.warp(block.timestamp + (arrival - Ticker.getTickNumber()) / Ticker.getTickRate() + 1);
    vm.prank(PLAYER);
    world.call(
      _artifactProxySystemId(namespace),
      abi.encodeCall(PinkBombSystem.destroyBls, (1, targetProof, target))
    );
    assertEq(uint256(world.df__readPlanet(target.planetHash).status), uint256(PlanetStatus.DESTROYED));
  }
}
