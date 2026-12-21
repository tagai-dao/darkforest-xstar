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
    return allowed(id, data);
  }

  function allowed(ResourceId id, bytes memory data) internal view returns (bool) {
    (bool ok, bytes memory result) = address(control)
      .staticcall(abi.encodePacked(abi.encodeCall(control.verify, (player, id, data)), device, uint256(0)));
    return ok && abi.decode(result, (bool));
  }

  function testArtifactUseScope() public {
    grant(device);
    bytes memory charge = abi.encodeWithSignature("chargeArtifact(uint256,uint256,bytes)", 2, 7, "");
    require(check("ArtifactSystem", charge));
    require(check("ArtifactSystem", abi.encodeWithSignature("activateArtifact(uint256,uint256,bytes)", 2, 7, "")));
    require(check("ArtifactSystem", abi.encodeWithSignature("shutdownArtifact(uint256,uint256)", 2, 7)));
    require(!check("ArtifactSystem", abi.encodeWithSignature("registerArtifact(uint256)", 7)));
    ResourceId bomb = ResourceId.wrap(bytes32("syatf.1") | (bytes32("ProxySystem") >> 128));
    ResourceId other = ResourceId.wrap(bytes32("syatf.6") | (bytes32("ProxySystem") >> 128));
    uint256[9] memory signals;
    bytes memory land = abi.encodeWithSelector(bytes4(0xf52b85bd), 7, new bytes(512), signals);
    require(allowed(bomb, land));
    require(!allowed(other, land));
    require(!allowed(bomb, charge));
    require(!allowed(bomb, abi.encodePacked(land, uint256(0))));
    require(!check("ArtifactSystem", land));
    uint256[8] memory proof;
    require(allowed(bomb, abi.encodeWithSelector(bytes4(0x36e0928f), 7, proof, signals)));
    grant(address(3));
    require(!allowed(bomb, land));
  }

  function testBatchOnlyForMaterialSystem() public {
    grant(device);
    uint256[11] memory amounts;
    amounts[2] = 9000;
    bytes memory data = abi.encodeWithSignature("withdrawResources(uint256,uint256,uint256[11])", 1, 0, amounts);
    require(check("WithdrawMaterial", data));
    require(!check("MoveSystem", data));
    require(!check("WithdrawMaterial", abi.encodePacked(data, uint256(0))));
  }

  function testBlsMoveScope() public {
    grant(device);
    uint256[11] memory signals;
    bytes4 selector = bytes4(keccak256("moveBls(bytes,uint256[11],uint256,uint256,uint256,uint256,bytes)"));
    bytes memory proof = new bytes(512);
    bytes memory cargo = abi.encode(new uint256[](0));
    require(check("MoveSystem", abi.encodeWithSelector(selector, proof, signals, 1, 0, 0, 0, cargo)));
    require(!check("MoveSystem", abi.encodeWithSelector(selector, proof, signals, 0, 1, 0, 0, cargo)));
    require(check("MoveSystem", abi.encodeWithSelector(selector, proof, signals, 1, 0, 1, 0, cargo)));
    require(!check("MoveSystem", abi.encodeWithSelector(selector, proof, signals, 0, 0, 1, 0, cargo)));
    require(!check("MoveSystem", abi.encodeWithSelector(selector, proof, signals, 1, 0, 1 << 32, 0, cargo)));
    require(check("PlanetJunkSystem", abi.encodeWithSignature("addJunkBls(uint256,uint256,bytes)", 1, 2, proof)));
    uint256[7] memory biome;
    require(check("ArtifactCreateSy", abi.encodeWithSignature("findArtifactBls(bytes,uint256[7])", proof, biome)));
  }

  function testClearJunkScope() public {
    bytes memory clear = abi.encodeWithSignature("clearJunk(uint256)", 123);
    require(!check("PlanetJunkSystem", clear));
    grant(device);
    require(check("PlanetJunkSystem", clear));
    require(!check("MoveSystem", clear));
    require(!check("PlanetJunkSystem", abi.encodePacked(clear, uint256(1))));
    require(!check("PlanetJunkSystem", abi.encodeWithSignature("buyJunk(uint256)", 1)));
    require(
      !check(
        "BuySilverSystem",
        abi.encodeWithSignature("buySilver(uint256,uint8,uint256,uint256)", 1, 0, 1 ether, block.timestamp + 300)
      )
    );
    require(!check("ArtifactSystem", abi.encodeWithSignature("withdrawArtifact(uint256,uint256)", 1, 2)));
    grant(address(3));
    require(!check("PlanetJunkSystem", clear));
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
    require(check("MoveSystem", abi.encodeWithSelector(bytes4(0xbbe55f42), words)));
    words[21] = 1 << 32;
    require(!check("MoveSystem", abi.encodeWithSelector(bytes4(0xbbe55f42), words)));
    grant(address(3));
    require(!check("ArtifactCreateSy", hex"e76aa429"));
  }
}
