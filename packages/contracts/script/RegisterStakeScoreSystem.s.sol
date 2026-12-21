// SPDX-License-Identifier: MIT
pragma solidity >=0.8.24;

import { Script } from "forge-std/Script.sol";
import { console } from "forge-std/console.sol";
import { RoundReads } from "./RoundReads.sol";
import { IMulticall3 } from "forge-std/interfaces/IMulticall3.sol";
import { ResourceId } from "@latticexyz/store/src/ResourceId.sol";

import { IWorld } from "../src/codegen/world/IWorld.sol";
import { DFUtils, PLANET_WITHDRAW_SILVER_SYSTEM_NAME, WITHDRAW_MATERIAL_SYSTEM_NAME } from "../src/lib/DFUtils.sol";
import { DFXStarStakingLib } from "../src/lib/DFXStarStakingLib.sol";
import { StakeScoreSystem } from "../src/systems/StakeScoreSystem.sol";
import { PlanetWithdrawSilverSystem } from "../src/systems/PlanetWithdrawSilverSystem.sol";
import { WithdrawMaterialSystem } from "../src/systems/WithdrawMaterialSystem.sol";

/// @notice 给已经部署的 World 补上记分根系统，并换成会走这条入口的两个提取系统。不重跑 PostDeploy。
contract RegisterStakeScoreSystem is Script, RoundReads {
  function run(address worldAddress) external {
    ResourceId silverId = DFUtils.getSystemResourceId(PLANET_WITHDRAW_SILVER_SYSTEM_NAME);
    ResourceId materialId = DFUtils.getSystemResourceId(WITHDRAW_MATERIAL_SYSTEM_NAME);
    IMulticall3.Call3[] memory calls = new IMulticall3.Call3[](3);
    calls[1] = _system(worldAddress, silverId);
    calls[2] = _system(worldAddress, materialId);
    IMulticall3.Result[] memory rows = _read(calls);
    (, bool silverPublic) = _registered(rows[1]);
    (, bool materialPublic) = _registered(rows[2]);

    uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
    vm.startBroadcast(deployerPrivateKey);
    IWorld world = IWorld(worldAddress);
    // 先挂上根系统，再替换提取系统。替换后的提取系统会立刻调用它。
    StakeScoreSystem stake = new StakeScoreSystem();
    world.registerSystem(DFXStarStakingLib.stakeScoreSystemId(), stake, true);
    PlanetWithdrawSilverSystem silver = new PlanetWithdrawSilverSystem();
    world.registerSystem(silverId, silver, silverPublic);
    WithdrawMaterialSystem material = new WithdrawMaterialSystem();
    world.registerSystem(materialId, material, materialPublic);
    vm.stopBroadcast();

    console.log("Stake score system", address(stake));
    console.log("Withdraw silver system", address(silver));
    console.log("Withdraw material system", address(material));
  }
}
