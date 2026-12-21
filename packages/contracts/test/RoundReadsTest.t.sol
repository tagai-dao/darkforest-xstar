// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;

import { IMulticall3 } from "forge-std/interfaces/IMulticall3.sol";
import { Systems } from "@latticexyz/world/src/codegen/tables/Systems.sol";
import { WorldResourceIdLib, ResourceId } from "@latticexyz/world/src/WorldResourceId.sol";
import { DFXStarConfig, SnarkConfig, Ticker } from "codegen/index.sol";
import { RoundReads } from "../script/RoundReads.sol";
import { BaseTest } from "./BaseTest.t.sol";

contract RoundReadsTest is BaseTest, RoundReads {
  function testDeploymentRecordsUseOrderedWorldCallsAndBlockAnchor() public {
    IMulticall3.Call3[] memory calls = new IMulticall3.Call3[](7);
    bytes32[] memory empty = new bytes32[](0);
    calls[1] = _row(worldAddress, Ticker._tableId, empty);
    calls[2] = _row(worldAddress, SnarkConfig._tableId, empty);
    calls[3] = _row(worldAddress, DFXStarConfig._tableId, empty);
    bytes16[3] memory names = [bytes16("BuySilverSystem"), bytes16("PlanetWithdrawSi"), bytes16("WithdrawMaterial")];
    for (uint256 i; i < names.length; ++i) {
      calls[4 + i] = _system(worldAddress, WorldResourceIdLib.encode("sy", "df", names[i]));
    }
    _expectPinned(calls, names);
    IMulticall3.Result[] memory rows = _read(calls);
    assertEq(abi.decode(rows[0].returnData, (uint256)), block.number);
    assertEq(_data(rows[1], 25).length, 25);
    assertEq(_data(rows[2], 34).length, 34);
    (,,,, address spender,) = DFXStarConfig.decodeStatic(_data(rows[3], 102));
    for (uint256 i = 4; i < rows.length; ++i) {
      (address target, bool open) = _registered(rows[i]);
      assertTrue(open);
      if (i == 4) assertEq(target, spender);
    }
  }

  function _expectPinned(IMulticall3.Call3[] memory calls, bytes16[3] memory names) private {
    address expected = 0xcA11bde05977b3631167028862bE2a173976CA11;
    bytes32[3] memory tables = [ResourceId.unwrap(Ticker._tableId), ResourceId.unwrap(SnarkConfig._tableId),
      ResourceId.unwrap(DFXStarConfig._tableId)];
    for (uint256 i = 1; i < calls.length; ++i) {
      assertEq(calls[i].target, worldAddress);
      assertFalse(calls[i].allowFailure);
      bytes32[] memory keys = new bytes32[](i < 4 ? 0 : 1);
      if (i >= 4) keys[0] = bytes32("sydf") | (bytes32(names[i - 4]) >> 128);
      bytes32 tableId = i < 4 ? tables[i - 1] : ResourceId.unwrap(Systems._tableId);
      assertEq(calls[i].callData, abi.encodeWithSignature("getRecord(bytes32,bytes32[])", tableId, keys));
    }
    calls[0] = IMulticall3.Call3(expected, false, abi.encodeWithSignature("getBlockNumber()"));
    vm.expectCall(expected, abi.encodeCall(IMulticall3.aggregate3, (calls)));
    delete calls[0];
  }
}
