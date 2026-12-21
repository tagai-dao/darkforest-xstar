// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;

import { BaseSystem } from "systems/internal/BaseSystem.sol";
import { EntryFee } from "codegen/tables/EntryFee.sol";
import { FeeRecipient } from "codegen/tables/FeeRecipient.sol";
import { ArtifactWithdrawal } from "codegen/tables/ArtifactWithdrawal.sol";
import { DFXStarConfig } from "codegen/tables/DFXStarConfig.sol";

import { IDFXStarScoreStaking } from "interfaces/nutbox/IDFXStarScoreStaking.sol";
import { IPool } from "nutbox/interfaces/IPool.sol";
import { ICommunity } from "nutbox/interfaces/ICommunity.sol";

interface IRoundFactory {
  function poolOfWorld(address world) external view returns (address);
}

contract AdminSystem is BaseSystem {
  function bindScorePool(address pool) public namespaceOwner whileGameOpen {
    if (DFXStarConfig.getScoreStakingPool() != address(0)) revert ScorePoolAlreadyBound();
    address factory = DFXStarConfig.getStakingFactory();
    address community = DFXStarConfig.getCommunity();
    if (
      pool.code.length == 0 || IRoundFactory(factory).poolOfWorld(_world()) != pool
        || IPool(pool).getFactory() != factory || IDFXStarScoreStaking(pool).world() != _world()
    ) revert ScorePoolWorldMismatch();
    if (IPool(pool).getCommunity() != community || !ICommunity(community).poolActived(pool)) {
      revert ScorePoolCommunityMismatch();
    }
    DFXStarConfig.setScoreStakingPool(pool);
    emit ScorePoolBound(pool);
  }

  error InvalidFeeRecipient();
  event ScorePoolBound(address indexed pool);
  event SilverBurnUpdated(uint16 burnBps);
  event EntryFeeUpdated(uint256 fee);

  event FeeRecipientUpdated(address indexed recipient);

  /// @notice Change the recipient of future game fees. Zero keeps new fees in the World balance.
  function updateFeeRecipient(address recipient) public namespaceOwner whileGameOpen {
    if (recipient == _world()) revert InvalidFeeRecipient();
    FeeRecipient.setRecipient(recipient);
    emit FeeRecipientUpdated(recipient);
  }

  /**
   * @notice To provide a convenient way for clients to update the entry fee for the game.
   * @param newEntryFee The new entry fee.
   */
  function updateEntryFee(uint256 newEntryFee) public namespaceOwner whileGameOpen {
    EntryFee.set(newEntryFee);
    emit EntryFeeUpdated(newEntryFee);
  }

  /**
   * @notice To provide a convenient way for clients to disable artifact withdrawal.
   */
  function disableArtifactWithdrawal() public namespaceOwner whileGameOpen {
    ArtifactWithdrawal.setDisabled(true);
  }

  /// @notice 调整非空池购银销毁比例。空池固定全额注入社区。
  function updateSilverBurnBps(uint16 burnBps) public namespaceOwner whileGameOpen {
    if (burnBps > 10_000) revert SilverBurnBpsOutOfRange();
    DFXStarConfig.setBurnBps(burnBps);
    emit SilverBurnUpdated(burnBps);
  }

  // TODO: move pause, unpause, updateTickerRate to here
}
