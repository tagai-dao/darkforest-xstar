// SPDX-License-Identifier: MIT
pragma solidity >=0.8.24;

import { Script } from "forge-std/Script.sol";
import { console } from "forge-std/console.sol";
import { stdToml } from "forge-std/StdToml.sol";
import { IDFXStarScoreStaking } from "interfaces/nutbox/IDFXStarScoreStaking.sol";
import { RoundReads } from "./RoundReads.sol";
import { IMulticall3 } from "forge-std/interfaces/IMulticall3.sol";
import { DFXStarConfig } from "codegen/tables/DFXStarConfig.sol";
import { ICommittee } from "nutbox/interfaces/ICommittee.sol";
import { ICommunity } from "nutbox/interfaces/ICommunity.sol";
import { IPool } from "nutbox/interfaces/IPool.sol";
import { Community } from "nutbox/Community.sol";

/// @notice 在已经存在的 AIPRO Nutbox 社区上新建 DFXStar 池。
/// @dev 不在 PostDeploy 里执行。社区 owner 确认比例后单独广播。
contract AddAIPRODFXStarPool is Script, RoundReads {
  using stdToml for string;

  function run() external {
    string memory toml = vm.readFile("df.aipro.toml");
    require(toml.readBool(".aipro.ready"), "df.aipro.toml ready=false");

    address token = toml.readAddress(".aipro.token");
    address community = toml.readAddress(".aipro.community");
    address factory = vm.envOr("DF_STAKE_FACTORY",toml.readAddress(".aipro.factory"));
    address world = toml.readAddress(".aipro.world");
    require(world.code.length > 0, "world required");
    address existing = _preflight(world, community, token, factory);
    if (existing != address(0)) {
      _verifyPool(existing, world, community, factory);
      console.log("Existing pool, bind with df__bindScorePool:", existing);
      return;
    }
    uint256[] memory rawRatios = toml.readUintArray(".aipro.ratios");

    // Community.adminAddPool checks the active count atomically at execution.
    require(rawRatios.length > 0, "missing pool ratios");
    uint16[] memory ratios = new uint16[](rawRatios.length);
    uint256 sum;
    for (uint256 i = 0; i < rawRatios.length; i++) {
      require(rawRatios[i] <= 10000, "ratio exceeds 10000");
      ratios[i] = uint16(rawRatios[i]);
      sum += rawRatios[i];
    }
    require(sum == 10000, "ratio sum must be 10000");

    uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
    address[] memory active = toml.readAddressArray(".aipro.active_pools");
    require(active.length + 1 == ratios.length, "one ratio per pool including the new pool");
    uint256 fee = _checkProposal(community, factory, active, vm.addr(deployerPrivateKey));
    require(fee == toml.readUint(".aipro.settings_fee_wei"), "community fee changed");
    vm.startBroadcast(deployerPrivateKey);
    // 调用者必须是 AIPRO Community owner。工厂必须已在 Committee 白名单中。
    // 这个 World 写进池子后不能改。只有它能向这个池记分。
    ICommunity(community).adminAddPool{ value: fee }("DFXStar Score Staking", ratios, factory, abi.encode(world));
    vm.stopBroadcast();

    address pool = _preflight(world, community, token, factory);
    _verifyPool(pool, world, community, factory);
    console.log("World owner: call df__bindScorePool with", pool);
  }

  function _checkProposal(
    address community, address factory, address[] memory active, address manager
  ) internal returns (uint256 fee) {
    IMulticall3.Call3[] memory calls = new IMulticall3.Call3[](3 + active.length);
    calls[1] = IMulticall3.Call3(community, false, abi.encodeCall(ICommunity.getCommittee, ()));
    calls[2] = IMulticall3.Call3(community, false, abi.encodeWithSignature("owner()"));
    for (uint256 i; i < active.length; ++i) {
      calls[3 + i] = IMulticall3.Call3(community, false, abi.encodeCall(ICommunity.activedPools, (i)));
    }
    IMulticall3.Result[] memory state = _read(calls);
    address committee = abi.decode(state[1].returnData, (address));
    require(abi.decode(state[2].returnData, (address)) == manager, "community owner required");
    for (uint256 i; i < active.length; ++i) {
      require(active[i] == abi.decode(state[3 + i].returnData, (address)), "active pool order changed");
    }

    calls = new IMulticall3.Call3[](3);
    calls[1] = IMulticall3.Call3(committee, false, abi.encodeCall(ICommittee.verifyContract, (factory)));
    calls[2] = IMulticall3.Call3(committee, false, abi.encodeCall(ICommittee.getCommunitySettingsFee, ()));
    state = _read(calls);
    require(abi.decode(state[1].returnData, (bool)), "factory is not approved");
    fee = abi.decode(state[2].returnData, (uint256));
  }

  function _preflight(address world, address community, address token, address factory) private returns (address pool) {
    IMulticall3.Call3[] memory calls = new IMulticall3.Call3[](6);
    calls[1] = IMulticall3.Call3(
      world, false, abi.encodeWithSignature("getRecord(bytes32,bytes32[])", DFXStarConfig._tableId, new bytes32[](0))
    );
    calls[2] = IMulticall3.Call3(world, false, abi.encodeWithSignature("df__gameEnded()"));
    calls[3] = IMulticall3.Call3(factory, false, abi.encodeWithSignature("poolOfWorld(address)", world));
    calls[4] = IMulticall3.Call3(community, false, abi.encodeCall(Community.getCommunityToken, ()));
    calls[5] = IMulticall3.Call3(factory, false, abi.encodeWithSignature("stakeLifecycleVersion()"));
    IMulticall3.Result[] memory results = _read(calls);
    require(abi.decode(results[5].returnData, (uint256)) == 2, "Upgrade DFX factory");
    (bytes memory data,,) = abi.decode(results[1].returnData, (bytes, bytes32, bytes));
    require(data.length == 102 && !abi.decode(results[2].returnData, (bool)), "Invalid round");
    pool = abi.decode(results[3].returnData, (address));
    require(abi.decode(results[4].returnData, (address)) == token, "community token mismatch");
    (address current, address payment, address configuredFactory, address configuredCommunity,,) =
      DFXStarConfig.decodeStatic(data);
    require(current == address(0) || current == pool, "already bound");
    require(payment == token && configuredFactory == factory && configuredCommunity == community, "World mismatch");
  }

  function _verifyPool(address pool, address world, address community, address factory) internal {
    IMulticall3.Call3[] memory calls = new IMulticall3.Call3[](6);
    calls[1] = IMulticall3.Call3(pool, false, abi.encodeCall(IDFXStarScoreStaking.world, ()));
    calls[2] = IMulticall3.Call3(community, false, abi.encodeCall(Community.poolActived, (pool)));
    calls[3] = IMulticall3.Call3(pool, false, abi.encodeCall(IPool.getCommunity, ()));
    calls[4] = IMulticall3.Call3(pool, false, abi.encodeCall(IPool.getFactory, ()));
    calls[5] = IMulticall3.Call3(pool, false, abi.encodeWithSignature("stakeLifecycleVersion()"));
    IMulticall3.Result[] memory results = _read(calls);
    require(abi.decode(results[5].returnData, (uint256)) == 2, "Upgrade DFX pool");
    require(abi.decode(results[3].returnData, (address)) == community && abi.decode(results[4].returnData, (address)) == factory, "foreign pool");
    require(
      abi.decode(results[1].returnData, (address)) == world && abi.decode(results[2].returnData, (bool)),
      "pool mismatch"
    );
  }
}
