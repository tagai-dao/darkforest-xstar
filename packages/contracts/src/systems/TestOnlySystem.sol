// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;

import { BaseSystem } from "systems/internal/BaseSystem.sol";
import { Biome, PlanetType, SpaceType, PlanetStatus, MaterialType } from "codegen/common.sol";
import { Planet as PlanetTable } from "codegen/tables/Planet.sol";
import { PlanetOwner } from "codegen/tables/PlanetOwner.sol";
import { PlanetJunkOwner } from "codegen/tables/PlanetJunkOwner.sol";
import { PlanetConstants } from "codegen/tables/PlanetConstants.sol";
import { Ticker } from "codegen/tables/Ticker.sol";
import { RevealedPlanet } from "codegen/tables/RevealedPlanet.sol";
import { Planet, PlanetLib } from "libraries/Planet.sol";
import { Proof } from "libraries/SnarkProof.sol";
import { SpawnInput } from "libraries/VerificationInput.sol";
import { DFUtils } from "libraries/DFUtils.sol";
import { SilverMarket } from "libraries/SilverMarket.sol";
import { GPTTokens } from "codegen/index.sol";
import { JunkConfig } from "codegen/tables/JunkConfig.sol";
import { PlayerJunk } from "codegen/tables/PlayerJunk.sol";
import { PlanetBiomeConfig, PlanetBiomeConfigData } from "codegen/tables/PlanetBiomeConfig.sol";
import { PlanetMaterialStorage } from "codegen/tables/PlanetMaterialStorage.sol";
import { PlanetMaterial } from "codegen/tables/PlanetMaterial.sol";
import { PlayerJunkLimit } from "codegen/tables/PlayerJunkLimit.sol";
import { DFXStarConfig } from "codegen/tables/DFXStarConfig.sol";
import { DFXStarConfigLib } from "libraries/DFXStarConfigLib.sol";

contract TestOnlySystem is BaseSystem {
  // function createPlanet(
  //   uint256 planetHash,
  //   address owner,
  //   uint8 perlin,
  //   uint8 level,
  //   PlanetType planetType,
  //   SpaceType spaceType,
  //   uint64 population,
  //   uint64 silver,
  //   uint24 upgrades
  // ) public {
  //   DFUtils.tick(_world());

  //   PlanetConstants.set(bytes32(planetHash), perlin, level, planetType, spaceType);

  //   PlanetOwner.set(bytes32(planetHash), owner);

  //   setPlanetJunkOwner(planetHash, owner, level);

  //   PlanetTable.set(bytes32(planetHash), Ticker.getTickNumber(), population, silver, upgrades, false);
  // }
  // function createPlanet(
  //   uint256 planetHash,
  //   address owner,
  //   uint8 perlin,
  //   uint8 level,
  //   PlanetType planetType,
  //   SpaceType spaceType,
  //   uint64 population,
  //   uint64 silver,
  //   uint24 upgrades
  // ) public {
  //   DFUtils.tick(_world());

  //   PlanetConstants.set(bytes32(planetHash), perlin, level, planetType, spaceType);
  //   PlanetOwner.set(bytes32(planetHash), owner);
  //   setPlanetJunkOwner(planetHash, owner, level);

  //   PlanetTable.set(bytes32(planetHash), Ticker.getTickNumber(), population, silver, upgrades, false);

  // }
  function createPlanet(
    uint256 planetHash,
    address owner,
    uint8 perlin,
    uint8 level,
    PlanetType planetType,
    SpaceType spaceType,
    uint64 population,
    uint64 silver,
    uint24 upgrades
  ) public {
    DFUtils.tick(_world());

    // 1. Save core metadata
    PlanetConstants.set(bytes32(planetHash), perlin, level, planetType, spaceType);
    PlanetOwner.set(bytes32(planetHash), owner);
    // 测试星和部署时预置的星不走 writeToStore，这里单独记进度。
    if (owner != address(0)) {
      SilverMarket.noteCapture(level);
    }
    setPlanetJunkOwner(planetHash, owner, level);

    PlanetTable.set(bytes32(planetHash), Ticker.getTickNumber(), population, silver, upgrades, false);

    // Biome biome = Biome(uint8(getPlanetBiome1(planetHash,perlin,spaceType)) - 1);
    // MaterialType[] memory allowed = PlanetLib.allowedMaterialsForBiome(biome);
    // for (uint i = 0; i < allowed.length; i++) {
    // MaterialLib.newMaterial(allowed[i], 1000 ether, 0.1 ether);
    // }
  }

  //   function getPlanetBiome1(uint256 planetHash , uint8 perlin , SpaceType spaceType) internal view returns (Biome) {
  //     // Compute biomebase deterministically from planet properties
  //     // Use a combination of planetHash and perlin to create a deterministic biomebase
  //     uint256 biomeBase = uint256(keccak256(abi.encodePacked(planetHash, perlin))) % 1000;
  //     return _getBiome1(spaceType, biomeBase);
  //   }

  //     function _getBiome1(SpaceType spaceType, uint256 biomeBase) internal view returns (Biome biome) {
  //     // 1. If planet is in Dead Space, its biome is Corrupted
  //     if (spaceType == SpaceType.DEAD_SPACE) {
  //         return Biome.CORRUPTED;                       // Dead space yields corrupted biome:contentReference[oaicite:8]{index=8}
  //     }
  //     // 2. Base index derived from spaceType (3 biome variants per zone)
  //     uint256 res = uint8(spaceType) * 3;
  //     PlanetBiomeConfigData memory config = PlanetBiomeConfig.get();  // Load threshold config:contentReference[oaicite:9]{index=9}

  //     // 3. Adjust index based on biomeBase against thresholds
  //     if (biomeBase < config.threshold1) {
  //         res -= 2;  // lowest biome variant for this zone
  //     } else if (biomeBase < config.threshold2) {
  //         res -= 1;  // middle biome variant
  //     }

  //     // 4. Cast to Biome (ensure within range)
  //     if (res > uint8(type(Biome).max)) {
  //         // Clamp to max enum value if somehow out of range
  //         res = uint8(type(Biome).max);
  //     }
  //     biome = Biome(res);
  // }

  function setPlanetJunkOwner(uint256 planetHash, address junkOwner, uint256 level) public {
    DFUtils.tick(_world());
    PlanetJunkOwner.set(bytes32(planetHash), junkOwner);
    uint256[] memory PLANET_LEVEL_JUNK = JunkConfig.getPLANET_LEVEL_JUNK();
    uint256 planetJunk = PLANET_LEVEL_JUNK[level];
    uint256 playerJunk = PlayerJunk.get(junkOwner);
    uint256 playerJunkLimit = PlayerJunkLimit.get(junkOwner);
    PlayerJunk.set(junkOwner, playerJunk + planetJunk);
  }

  function revealPlanetByAdmin(uint256 planetHash, int256 x, int256 y) public {
    RevealedPlanet.set(bytes32(planetHash), int32(x), int32(y), _msgSender());
  }

  function safeSetOwner(
    address newOwner,
    uint256[2] memory _a,
    uint256[2][2] memory _b,
    uint256[2] memory _c,
    uint256[9] memory _input
  ) public {
    Proof memory proof;
    proof.genFrom(_a, _b, _c);
    SpawnInput memory input;
    input.genFrom(_input);

    address worldAddress = _world();
    DFUtils.tick(worldAddress);

    DFUtils.verify(worldAddress, abi.encode(proof), input);

    // new planet instances in memory
    Planet memory planet = DFUtils.readAnyPlanet(worldAddress, input.planetHash, input.perlin, input.radiusSquare);
    planet.changeOwner(newOwner);
    planet._initPopulationAndSilver();

    planet.writeToStore();
  }

  /**
   * @notice Admin adds GPT tokens to a player.
   * @param player Address of the player
   * @param amount Number of GPT tokens to add
   */
  function addGPTTokens(address player, uint256 amount) public {
    GPTTokens.set(player, GPTTokens.get(player) + amount);
  }

  /// @notice 把本局的积分池写进配置。已经指向一个有代码的池之后，不能再换成别的池。
  function setDFXStarConfig(
    address scoreStakingPool,
    address paymentToken,
    address stakingFactory,
    address community,
    address buySilverSystem
  ) public {
    address current = DFXStarConfig.getScoreStakingPool();
    // 已经指向一个有代码的池就不能换。仅允许修复旧测试存档中无代码的占位地址。
    if (current.code.length > 0 && scoreStakingPool != current) revert ScorePoolAlreadyBound();
    // Disabling silver payments must not discard the binding of an existing pool.
    if (paymentToken == address(0) && scoreStakingPool != address(0)) {
      if (scoreStakingPool != current) revert DFXStarCommunityNotConfigured();
      if (community == address(0)) community = DFXStarConfig.getCommunity();
    }
    // 改地址时保留已经写好的销毁比例，避免把管理员设过的数清成 0。
    uint16 burnBps = DFXStarConfig.getBurnBps();
    DFXStarConfigLib.set(_world(), scoreStakingPool, paymentToken, stakingFactory, community, buySilverSystem, burnBps);
  }

  function addMaterial(uint256 planetHash, MaterialType materialType, uint256 amount) public {
    uint256 exsitMap = PlanetMaterialStorage.get(bytes32(planetHash));
    PlanetMaterialStorage.set(bytes32(planetHash), exsitMap | (1 << uint8(materialType)));
    PlanetMaterial.set(
      bytes32(planetHash),
      uint8(materialType),
      PlanetMaterial.get(bytes32(planetHash), uint8(materialType)) + amount
    );
  }
}
