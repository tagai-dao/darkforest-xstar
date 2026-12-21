// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;

import { BaseSystem } from "systems/internal/BaseSystem.sol";
import { Ticker } from "codegen/tables/Ticker.sol";
import { RevealedPlanet } from "codegen/tables/RevealedPlanet.sol";
import { LastReveal } from "codegen/tables/LastReveal.sol";
import { TempConfigSet } from "codegen/tables/TempConfigSet.sol";
import { Planet } from "libraries/Planet.sol";
import { SeasonProof } from "libraries/SeasonProof.sol";
import { Proof } from "libraries/SnarkProof.sol";
import { RevealInput } from "libraries/VerificationInput.sol";
import { DFUtils } from "libraries/DFUtils.sol";
import { GlobalStats } from "codegen/tables/GlobalStats.sol";
import { PlayerStats } from "codegen/tables/PlayerStats.sol";

contract PlanetRevealSystem is BaseSystem {
  function revealLocation(Proof memory proof, RevealInput memory input) public {
    _revealLocation(abi.encode(proof), input);
  }

  function revealLocationBls(bytes calldata proof, uint256[9] memory signals) public {
    require(proof.length == 512, "Wrong BLS proof length");
    RevealInput memory input;
    input.genFrom(signals);
    _revealLocation(proof, input);
  }

  function _revealLocation(bytes memory proof, RevealInput memory input) internal requireGamePass entryFee {
    GlobalStats.setRevealLocationCount(GlobalStats.getRevealLocationCount() + 1);
    PlayerStats.setRevealLocationCount(_msgSender(), PlayerStats.getRevealLocationCount(_msgSender()) + 1);

    address worldAddress = _world();
    DFUtils.tick(worldAddress);

    DFUtils.verify(worldAddress, proof, input);

    address player = _msgSender();
    uint256 currentTick = Ticker.getTickNumber();

    if (LastReveal.get(player) == 0 || LastReveal.get(player) + TempConfigSet.getRevealCd() <= currentTick) {
      LastReveal.set(player, uint64(currentTick));
    } else {
      revert RevealTooOften();
    }

    int256 x = SeasonProof.coordinate(input.x);
    int256 y = SeasonProof.coordinate(input.y);
    Planet memory planet = DFUtils.readAnyPlanet(worldAddress, input.planetHash, input.perlin, uint256(x * x + y * y));

    RevealedPlanet.set(bytes32(input.planetHash), int32(x), int32(y), _msgSender());
    planet.writeToStore();
  }

  function legacyRevealLocation(
    uint256[2] memory _a,
    uint256[2][2] memory _b,
    uint256[2] memory _c,
    uint256[9] memory _input
  ) public requireGamePass {
    Proof memory proof;
    proof.genFrom(_a, _b, _c);
    RevealInput memory input;
    input.genFrom(_input);
    revealLocation(proof, input);
  }

}
