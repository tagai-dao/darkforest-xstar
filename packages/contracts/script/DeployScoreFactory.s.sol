// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;

import { Script } from "forge-std/Script.sol";
import { console } from "forge-std/console.sol";
import { DFXStarScoreStakingFactory } from "nutbox/dapps/dfxstar-score-staking/DFXStarScoreStakingFactory.sol";

/// Deploy once per community factory. The committee owner approves the resulting
/// address before the first World is configured with DF_STAKE_FACTORY.
contract DeployScoreFactory is Script {
  function run(address communityFactory) external returns (address factory) {
    require(communityFactory.code.length > 0, "Community factory missing");
    vm.startBroadcast();
    factory = address(new DFXStarScoreStakingFactory(communityFactory));
    vm.stopBroadcast();
    console.log("DF_STAKE_FACTORY", factory);
  }
}
