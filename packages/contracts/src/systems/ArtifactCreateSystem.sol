// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;

import { BaseSystem } from "systems/internal/BaseSystem.sol";
import { Proof } from "libraries/SnarkProof.sol";
import { BiomebaseInput } from "libraries/VerificationInput.sol";
import { Planet } from "libraries/Planet.sol";
import { Artifact } from "libraries/Artifact.sol";
import { Counter } from "codegen/tables/Counter.sol";
import { DFUtils } from "libraries/DFUtils.sol";
import { GlobalStats } from "codegen/tables/GlobalStats.sol";
import { PlayerStats } from "codegen/tables/PlayerStats.sol";

contract ArtifactCreateSystem is BaseSystem {
  function prospectPlanet(uint256 planetHash) public requireGamePass entryFee {
    GlobalStats.setProspectPlanetCount(GlobalStats.getProspectPlanetCount() + 1);
    PlayerStats.setProspectPlanetCount(_msgSender(), PlayerStats.getProspectPlanetCount(_msgSender()) + 1);

    address worldAddress = _world();
    DFUtils.tick(worldAddress);

    Planet memory planet = DFUtils.readJunkCheckedPlanet(worldAddress, planetHash);
    planet.prospect(_msgSender());
    planet.writeToStore();
  }

  function findingArtifact(Proof memory proof, BiomebaseInput memory input) public {
    _findingArtifact(abi.encode(proof), input);
  }

  function findArtifactBls(bytes calldata proof, uint256[7] memory signals) public {
    require(proof.length == 512, "Wrong BLS proof length");
    BiomebaseInput memory input;
    input.genFrom(signals);
    _findingArtifact(proof, input);
  }

  function _findingArtifact(bytes memory proof, BiomebaseInput memory input) internal requireGamePass entryFee {
    GlobalStats.setFindArtifactCount(GlobalStats.getFindArtifactCount() + 1);
    PlayerStats.setFindArtifactCount(_msgSender(), PlayerStats.getFindArtifactCount(_msgSender()) + 1);

    address worldAddress = _world();
    DFUtils.tick(worldAddress);

    DFUtils.verify(worldAddress, proof, input);

    Planet memory planet = DFUtils.readJunkCheckedPlanet(worldAddress, input.planetHash);
    Artifact memory artifact = planet.findArtifact(_msgSender(), input.biomebase);

    Counter.setArtifact(uint24(artifact.id));
    artifact.writeToStore();
    planet.writeToStore();
  }

  /**
   * @notice For backward compatibility, we keep the old findArtifact function signature.
   */
  function findArtifact(
    uint256[2] memory _a,
    uint256[2][2] memory _b,
    uint256[2] memory _c,
    uint256[7] memory _input
  ) public requireGamePass {
    Proof memory proof;
    proof.genFrom(_a, _b, _c);
    BiomebaseInput memory input;
    input.genFrom(_input);
    return findingArtifact(proof, input);
  }
}
