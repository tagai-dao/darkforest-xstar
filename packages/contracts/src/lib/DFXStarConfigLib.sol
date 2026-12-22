// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;

import { DFXStarConfig } from "codegen/tables/DFXStarConfig.sol";
import { Errors } from "interfaces/errors.sol";
import { ICommunity } from "nutbox/interfaces/ICommunity.sol";
import { IPool } from "nutbox/interfaces/IPool.sol";
import { IDFXStarScoreStaking } from "interfaces/nutbox/IDFXStarScoreStaking.sol";

interface IRoundFactory {
  function poolOfWorld(address world) external view returns (address);
}

library DFXStarConfigLib {
  function set(
    address worldAddress,
    address scoreStakingPool,
    address paymentToken,
    address stakingFactory,
    address community,
    address buySilverSystem,
    uint16 burnBps
  ) internal {
    if (paymentToken != address(0)) {
      if (community.code.length == 0) revert Errors.DFXStarCommunityNotConfigured();
      if (ICommunity(community).getCommunityToken() != paymentToken) revert Errors.PaymentTokenCommunityMismatch();
      if (paymentToken.code.length == 0 || stakingFactory.code.length == 0) revert Errors.DFXStarPoolNotConfigured();
    }

    if (scoreStakingPool != address(0)) {
      if (scoreStakingPool.code.length == 0) revert Errors.DFXStarPoolNotConfigured();
      if (IDFXStarScoreStaking(scoreStakingPool).world() != worldAddress) revert Errors.ScorePoolWorldMismatch();
      if (IPool(scoreStakingPool).getCommunity() != community) revert Errors.ScorePoolCommunityMismatch();
      if (stakingFactory.code.length == 0 || IPool(scoreStakingPool).getFactory() != stakingFactory) {
        revert Errors.ScorePoolFactoryMismatch();
      }
      if (IRoundFactory(stakingFactory).poolOfWorld(worldAddress) != scoreStakingPool) {
        revert Errors.ScorePoolFactoryMismatch();
      }
      if (community.code.length == 0 || !ICommunity(community).poolActived(scoreStakingPool)) {
        revert Errors.ScorePoolCommunityMismatch();
      }
    }

    DFXStarConfig.set(scoreStakingPool, paymentToken, stakingFactory, community, buySilverSystem, burnBps);
  }
}
