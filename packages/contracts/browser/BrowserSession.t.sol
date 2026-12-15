// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;
import { BrowserSession, ResourceId } from "./BrowserSession.sol";

contract BrowserSessionTest {
  BrowserSession control = new BrowserSession(address(this));
  address player = address(1);
  address device = address(2);

  function grant(address who) internal {
    (bool ok,) = address(control)
      .call(
        abi.encodePacked(abi.encodeCall(control.authorize, (who, uint64(block.timestamp + 1 days))), player, uint256(0))
      );
    require(ok);
  }

  function check(bytes16 name, bytes memory data) internal view returns (bool) {
    ResourceId id = ResourceId.wrap(bytes32("sydf") | (bytes32(name) >> 128));
    (bool ok, bytes memory result) = address(control)
      .staticcall(abi.encodePacked(abi.encodeCall(control.verify, (player, id, data)), device, uint256(0)));
    return ok && abi.decode(result, (bool));
  }

  function testScopeAndRotation() public {
    require(!check("ArtifactCreateSy", hex"e76aa429"));
    grant(device);
    require(check("ArtifactCreateSy", hex"e76aa429"));
    require(!check("PlayerSystem", hex"e76aa429"));
    require(!check("ArtifactCreateSy", hex"deadbeef"));
    uint256[23] memory words;
    require(!check("MoveSystem", abi.encodeWithSelector(bytes4(0xbbe55f42), words)));
    words[19] = 1;
    require(check("MoveSystem", abi.encodeWithSelector(bytes4(0xbbe55f42), words)));
    words[21] = 1;
    require(!check("MoveSystem", abi.encodeWithSelector(bytes4(0xbbe55f42), words)));
    grant(address(3));
    require(!check("ArtifactCreateSy", hex"e76aa429"));
  }
}
