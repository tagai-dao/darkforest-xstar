// SPDX-License-Identifier: MIT
pragma solidity >=0.8.24;

import { IMulticall3 } from "forge-std/interfaces/IMulticall3.sol";

import { Systems } from "@latticexyz/world/src/codegen/tables/Systems.sol";
import { ResourceId } from "@latticexyz/store/src/ResourceId.sol";

abstract contract RoundReads {
  address constant MULTICALL = 0xcA11bde05977b3631167028862bE2a173976CA11;

  function _row(address world, ResourceId tableId, bytes32[] memory keys) internal pure returns (IMulticall3.Call3 memory) {
    return IMulticall3.Call3(world, false, abi.encodeWithSignature("getRecord(bytes32,bytes32[])", tableId, keys));
  }

  function _system(address world, ResourceId id) internal pure returns (IMulticall3.Call3 memory) {
    bytes32[] memory keys = new bytes32[](1);
    keys[0] = ResourceId.unwrap(id);
    return _row(world, Systems._tableId, keys);
  }

  function _data(IMulticall3.Result memory row, uint256 width) internal pure returns (bytes memory value) {
    (value,,) = abi.decode(row.returnData, (bytes, bytes32, bytes));
    require(row.success && value.length == width, "Incomplete World record");
  }

  function _registered(IMulticall3.Result memory row) internal view returns (address target, bool open) {
    (target, open) = Systems.decodeStatic(_data(row, 21));
    require(target.code.length > 0, "Unregistered system");
  }

  function _read(IMulticall3.Call3[] memory calls) internal returns (IMulticall3.Result[] memory results) {
    require(
      (block.chainid == 56 || block.chainid == 31337) && MULTICALL.codehash == 0xd5c15df687b16f2ff992fc8d767b4216323184a2bbc6ee2f9c398c318e770891,
      "Unverified BSC Multicall3"
    );
    calls[0] = IMulticall3.Call3(MULTICALL, false, abi.encodeCall(IMulticall3.getBlockNumber, ()));
    results = IMulticall3(MULTICALL).aggregate3(calls);
    require(
      results.length == calls.length && abi.decode(results[0].returnData, (uint256)) == block.number,
      "Snapshot mismatch"
    );
    for (uint256 i; i < results.length; i++) {
      require(results[i].success && results[i].returnData.length > 0, "Missing result");
    }
  }
}
