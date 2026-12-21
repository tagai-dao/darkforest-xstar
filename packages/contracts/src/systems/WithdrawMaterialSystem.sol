// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;

import { BaseSystem } from "systems/internal/BaseSystem.sol";
import { Planet } from "libraries/Planet.sol";
import { PlanetType, MaterialType, Biome } from "codegen/common.sol";
import { PlayerWithdrawMaterial } from "codegen/tables/PlayerWithdrawMaterial.sol";
import { PlayerWithdrawSilver } from "codegen/tables/PlayerWithdrawSilver.sol";
import { PlayerScore } from "codegen/tables/PlayerScore.sol";
import { RipWithdrawal } from "libraries/RipWithdrawal.sol";
import { DFUtils } from "libraries/DFUtils.sol";
import { GuildUtils } from "libraries/GuildUtils.sol";
import { Guild } from "codegen/tables/Guild.sol";
import { GlobalStats } from "codegen/tables/GlobalStats.sol";
import { PlayerStats } from "codegen/tables/PlayerStats.sol";
import { Errors } from "interfaces/errors.sol";
import { DFXStarStakingLib } from "libraries/DFXStarStakingLib.sol";

contract WithdrawMaterialSystem is BaseSystem {
  /**
   * @notice Withdraw material on Spacetime RIP with biome-based scoring.
   * @param planetHash Planet hash
   * @param materialType Material type to withdraw
   * @param materialToWithdraw Material amount to withdraw
   */
  function withdrawMaterial(
    uint256 planetHash,
    MaterialType materialType,
    uint256 materialToWithdraw
  ) public whileGameOpen entryFee {
    Planet memory planet = _rip(planetHash);
    address player = _msgSender();
    uint256 score = _takeMaterial(planet, player, materialType, materialToWithdraw);
    _settle(planet, player, score);
  }

  error EmptyWithdrawal();
  event ResourcesWithdrawn(address indexed player, uint256 indexed planetHash, uint256 silver, uint256[11] materials, uint256 points);

  /// @notice Index i means MaterialType(i+1). A zero slot skips the resource.
  function withdrawResources(
    uint256 planetHash,
    uint256 silver,
    uint256[11] calldata amounts
  ) public whileGameOpen entryFee {
    Planet memory planet = _rip(planetHash);
    address player = _msgSender();
    if (silver != 0) {
      if (silver > planet.silver) revert InsufficientSilverOnPlanet();
      RipWithdrawal.checkMinimum(silver, planet.silverCap);
      planet.silver -= silver;
      PlayerWithdrawSilver.set(player, PlayerWithdrawSilver.get(player) + silver);
      GlobalStats.setWithdrawSilverCount(GlobalStats.getWithdrawSilverCount() + 1);
      PlayerStats.setWithdrawSilverCount(player, PlayerStats.getWithdrawSilverCount(player) + 1);
    }
    uint256 score = silver;
    for (uint256 i; i < amounts.length; ++i) {
      if (amounts[i] != 0) score += _takeMaterial(planet, player, MaterialType(i + 1), amounts[i]);
    }
    if (score == 0) revert EmptyWithdrawal();
    _settle(planet, player, score);
    emit ResourcesWithdrawn(player, planetHash, silver, amounts, score);
  }

  function _rip(uint256 planetHash) private returns (Planet memory planet) {
    address world = _world();
    DFUtils.tick(world);
    planet = DFUtils.readJunkCheckedPlanet(world, planetHash);
    if (planet.owner != _msgSender()) revert NotPlanetOwner();
    if (planet.planetType != PlanetType.SPACETIME_RIP) revert InvalidPlanetType();
  }

  function _takeMaterial(
    Planet memory planet, address player, MaterialType kind, uint256 amount
  ) private returns (uint256) {
    uint256 current = planet.getMaterial(kind);
    if (amount > current) revert InsufficientMaterialOnPlanet();
    RipWithdrawal.checkMinimum(amount, planet.getMaterialCap(kind));
    planet.setMaterial(kind, current - amount);
    PlayerWithdrawMaterial.set(player, uint8(kind), PlayerWithdrawMaterial.get(player, uint8(kind)) + amount);
    GlobalStats.setWithdrawMaterialCount(GlobalStats.getWithdrawMaterialCount() + 1);
    PlayerStats.setWithdrawMaterialCount(player, PlayerStats.getWithdrawMaterialCount(player) + 1);
    return amount * getBiomeScoreMultiplier(kind);
  }

  function _settle(Planet memory planet, address player, uint256 score) private {
    PlayerScore.set(player, PlayerScore.get(player) + score);
    uint8 guildId = GuildUtils.getCurrentGuildId(player);
    if (guildId != 0) Guild.setSilver(guildId, Guild.getSilver(guildId) + score);
    planet.writeToStore();
    DFXStarStakingLib.stakeScoreDelta(player, score);
  }

  /**
   * @notice 材料提现的分数乘数。得分 = 提现数量 × 返回值，结果直接入账，不再除以 10 或 100。
   * @dev 银提现是 1 单位 1 分，而且银可以用代币买。若材料只比银贵几倍，买银再提走就等于付费质押。
   *      这里的地板是 100：同样数量的最便宜材料也值 105 倍银，买来的银因此留作升级。
   *      100 到 600 只是材料之间的风险阶梯，水晶体 105，腐化水晶 600，大约 6 倍，不是相对银的 6 倍。
   *      按材料类型取值，不按生物群系。
   */
  function getBiomeScoreMultiplier(MaterialType materialType) internal pure returns (uint256 multiplier) {
    if (materialType == MaterialType.CORRUPTED_CRYSTAL) {
      multiplier = 600;
    } else if (materialType == MaterialType.BLACKALLOY) {
      multiplier = 400;
    } else if (materialType == MaterialType.PYROSTEEL) {
      multiplier = 300;
    } else if (materialType == MaterialType.SCRAPIUM) {
      multiplier = 250;
    } else if (materialType == MaterialType.CRYOSTONE) {
      multiplier = 200;
    } else if (materialType == MaterialType.SANDGLASS) {
      multiplier = 180;
    } else if (materialType == MaterialType.MYCELIUM) {
      multiplier = 150;
    } else if (materialType == MaterialType.AURORIUM) {
      multiplier = 130;
    } else if (materialType == MaterialType.WINDSTEEL) {
      multiplier = 120;
    } else if (materialType == MaterialType.LIVING_WOOD) {
      multiplier = 110;
    } else if (materialType == MaterialType.WATER_CRYSTALS) {
      multiplier = 105;
    } else {
      // UNKNOWN 以及未单列的材料。地板 100，避免和可购买的银（1 分）挤在同一档。
      multiplier = 100;
    }
  }
}
