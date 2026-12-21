// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;

import { BaseSystem } from "systems/internal/BaseSystem.sol";
import { Planet } from "libraries/Planet.sol";
import { Artifact } from "libraries/Artifact.sol";
import { ArtifactNFT } from "codegen/tables/ArtifactNFT.sol";
import { Artifact as ArtifactTable } from "codegen/tables/Artifact.sol";
import { ArtifactOwner } from "codegen/tables/ArtifactOwner.sol";
import { ArtifactWithdrawal } from "codegen/tables/ArtifactWithdrawal.sol";
import { DFUtils } from "libraries/DFUtils.sol";
import { PlanetType, ArtifactStatus } from "codegen/common.sol";
import { IArtifactNFT } from "tokens/IArtifactNFT.sol";
import { GameEnded } from "codegen/tables/GameEnded.sol";
import { ArtifactExit } from "codegen/tables/ArtifactExit.sol";
import { ArtifactSettlement } from "libraries/ArtifactSettlement.sol";
import { ArtifactLib } from "libraries/Artifact.sol";
import { GlobalStats } from "codegen/tables/GlobalStats.sol";
import { PlayerStats } from "codegen/tables/PlayerStats.sol";

contract ArtifactPortalSystem is BaseSystem {
  error UntrustedArtifactWorld();

  address private immutable trustedWorld;

  constructor(address worldAddress) {
    if (worldAddress.code.length == 0) revert UntrustedArtifactWorld();
    trustedWorld = worldAddress;
  }

  modifier onlyTrustedWorld() {
    if (msg.sender != trustedWorld) revert UntrustedArtifactWorld();
    _;
  }

  event ArtifactClaimed(uint256 indexed planetHash, uint32 indexed artifactId, address indexed recipient);
  error InvalidArtifactId();
  error ArtifactAlreadyClaimed();

  /// @notice For a flight use its current destination, including the return leg of a recall.
  function finalArtifactOwner(uint256 planetHash, uint256 artifactId) public view onlyTrustedWorld returns (address) {
    if (artifactId == 0 || artifactId > type(uint32).max) revert InvalidArtifactId();
    if (!GameEnded.get() || ArtifactExit.get(uint32(artifactId)) != address(0)) return address(0);
    return ArtifactSettlement.owner(trustedWorld, planetHash, uint32(artifactId));
  }

  function withdrawArtifact(uint256 planetHash, uint256 artifactId) public onlyTrustedWorld {
    if (artifactId == 0 || artifactId > type(uint32).max) revert InvalidArtifactId();
    if (GameEnded.get()) {
      uint32 id = uint32(artifactId);
      if (ArtifactExit.get(id) != address(0)) revert ArtifactAlreadyClaimed();
      address recipient = finalArtifactOwner(planetHash, artifactId);
      if (recipient == address(0) || recipient != _msgSender()) revert NotArtifactOwner();
      // Record before any NFT or receiver callback. Preserve the final board.
      ArtifactExit.set(id, recipient);
      _release(recipient, id, ArtifactTable.getArtifactIndex(id), uint8(ArtifactTable.getRarity(id)), uint8(ArtifactTable.getBiome(id)));
      emit ArtifactClaimed(planetHash, id, recipient);
      return;
    }
    GlobalStats.setWithdrawArtifactCount(GlobalStats.getWithdrawArtifactCount() + 1);
    PlayerStats.setWithdrawArtifactCount(_msgSender(), PlayerStats.getWithdrawArtifactCount(_msgSender()) + 1);

    address worldAddress = _world();
    DFUtils.tick(worldAddress);

    Planet memory planet = DFUtils.readJunkCheckedPlanet(worldAddress, planetHash);

    if (planet.planetType != PlanetType.SPACETIME_RIP) {
      revert InvalidPlanetType();
    }
    Artifact memory artifact = planet.mustGetArtifact(artifactId);
    if (planet.owner != _msgSender()) {
      revert NotPlanetOwner();
    }
    if (artifact.status != ArtifactStatus.DEFAULT) {
      revert ArtifactInUse();
    }
    if (uint8(artifact.rarity) >= planet.level) {
      revert ArtifactRarityTooHigh();
    }
    if (ArtifactWithdrawal.getDisabled()) revert ArtifactWithdrawalDisabled();
    planet.removeArtifact(artifactId);

    planet.writeToStore();
    ArtifactOwner.deleteRecord(uint32(artifactId));
    ArtifactTable.deleteRecord(uint32(artifactId));
    _release(planet.owner, artifactId, uint8(artifact.artifactIndex), uint8(artifact.rarity), uint8(artifact.biome));
  }

  function _release(address recipient, uint256 id, uint8 index, uint8 rarity, uint8 biome) private {
    IArtifactNFT nft = IArtifactNFT(ArtifactNFT.get());
    address holder = nft.holderOf(id);
    if (holder == address(0)) {
      nft.mint(recipient, id, index, rarity, biome);
    } else {
      if (holder != trustedWorld) revert ArtifactOutOfControl();
      nft.safeTransferFrom(trustedWorld, recipient, id);
    }
  }

  function depositArtifact(uint256 planetHash, uint256 artifactId) public onlyTrustedWorld whileGameOpen {
    if (artifactId == 0 || artifactId > type(uint32).max) revert InvalidArtifactId();
    if (ArtifactWithdrawal.getDisabled()) revert ArtifactWithdrawalDisabled();
    GlobalStats.setDepositArtifactCount(GlobalStats.getDepositArtifactCount() + 1);
    PlayerStats.setDepositArtifactCount(_msgSender(), PlayerStats.getDepositArtifactCount(_msgSender()) + 1);

    address worldAddress = _world();
    DFUtils.tick(worldAddress);

    Planet memory planet = DFUtils.readJunkCheckedPlanet(worldAddress, planetHash);

    if (planet.planetType != PlanetType.SPACETIME_RIP) {
      revert InvalidPlanetType();
    }
    if (planet.owner != _msgSender()) {
      revert NotPlanetOwner();
    }
    IArtifactNFT nft = IArtifactNFT(ArtifactNFT.get());
    (uint8 index, uint8 rarity, uint8 biome) = nft.getArtifact(artifactId);
    if (uint8(rarity) >= planet.level) {
      revert ArtifactRarityTooHigh();
    }
    Artifact memory artifact = ArtifactLib.NewArtifactFromNFT(artifactId, planetHash, index, rarity, biome);
    if (planet.hasArtifactSlot()) {
      planet.pushArtifact(artifact.id);
    } else {
      revert ArtifactStorageFull();
    }

    nft.depositFrom(worldAddress, artifactId, _msgSender());
    artifact.writeToStore();
    planet.writeToStore();
  }
}
