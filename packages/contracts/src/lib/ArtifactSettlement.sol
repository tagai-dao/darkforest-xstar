// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;

import { IPlanetReadSystem } from "codegen/world/IPlanetReadSystem.sol";
import { Move, MoveData } from "codegen/tables/Move.sol";
import { Planet } from "libraries/Planet.sol";
import { PendingMoveQueue, PendingMoveQueueLib } from "libraries/Move.sol";
import { Artifact } from "codegen/tables/Artifact.sol";
import { ArtifactStatus } from "codegen/common.sol";

/// @dev Settle arrivals on a view copy at the frozen tick. Claims cannot change the outcome of the round.
library ArtifactSettlement {
  function owner(address world, uint256 planetHash, uint32 id) public view returns (address) {
    if (Artifact.getArtifactIndex(id) == 0 || Artifact.getStatus(id) == ArtifactStatus.BROKEN) return address(0);
    Planet memory planet = IPlanetReadSystem(world).df__readPlanet(planetHash);
    if (planet.artifactStorage.Has(id)) return planet.owner;
    // Only flights strictly after the cutoff remain in this bounded queue.
    PendingMoveQueue memory queue = planet.moveQueue;
    for (uint256 i; i < queue.number; ++i) {
      uint8 slot = uint8(queue.indexes[(queue.head + i) % PendingMoveQueueLib.MAX_MOVE_QUEUE_SIZE]);
      MoveData memory flight = Move.get(bytes32(planetHash), slot);
      if (flight.artifact == id) return flight.captain;
    }
    return address(0);
  }
}
