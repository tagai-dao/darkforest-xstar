// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;

import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { SafeERC20 } from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import { ICommunity } from "nutbox/interfaces/ICommunity.sol";
import { IHourlyTickCalculator } from "nutbox/interfaces/IHourlyTickCalculator.sol";
import { BaseSystem } from "systems/internal/BaseSystem.sol";
import { Planet } from "libraries/Planet.sol";
import { PlanetType } from "codegen/common.sol";
import { PlanetConstants } from "codegen/tables/PlanetConstants.sol";
import { Player } from "codegen/tables/Player.sol";
import { DFXStarConfig } from "codegen/tables/DFXStarConfig.sol";
import { SilverPrice } from "codegen/tables/SilverPrice.sol";
import { SilverBurnStats } from "codegen/tables/SilverBurnStats.sol";
import { DFUtils } from "libraries/DFUtils.sol";
import { SilverMarket } from "libraries/SilverMarket.sol";
import { IDFXStarScoreStaking } from "interfaces/nutbox/IDFXStarScoreStaking.sol";

/// @notice 空池购银全额注入社区，有质押时按 burnBps 销毁并注入余款。
contract BuySilverSystem is BaseSystem {
  using SafeERC20 for IERC20;

  /// @dev 常用销毁地址。代币转到这里就离开流通，合约不再持有。
  address internal constant BURN_ADDRESS = 0x000000000000000000000000000000000000dEaD;

  /// @dev 万分比的分母。5000 是一半，10000 是整笔。
  uint256 internal constant BPS_DENOMINATOR = 10_000;

  error UntrustedBuySilverWorld();
  error SilverPriceExceeded(uint256 actualPrice, uint256 maxPrice);
  error SilverOrderExpired(uint256 deadline);
  event SilverPurchased(address indexed buyer, uint256 indexed planetHash, uint8 tier, uint256 price, uint256 silver);
  event SilverPriceUpdated(uint32 previousBps, uint32 newBps);


  address public immutable trustedWorld;

  constructor(address worldAddress) {
    if (worldAddress.code.length == 0) revert UntrustedBuySilverWorld();
    trustedWorld = worldAddress;
  }

  modifier onlyTrustedWorld() {
    // Authenticate the real caller before using MUD's forwarded player or store context.
    if (msg.sender != trustedWorld) revert UntrustedBuySilverWorld();
    _;
  }

  function updateSilverPriceBps(uint32 silverPriceBps) public onlyTrustedWorld namespaceOwner whileGameOpen {
    SilverMarket.validateBps(silverPriceBps);
    uint32 previous = SilverPrice.get();
    SilverPrice.set(silverPriceBps);
    emit SilverPriceUpdated(previous, silverPriceBps);
  }

  function quoteBuySilver(uint256 planetHash, uint8 tier)
    public
    view
    onlyTrustedWorld
    returns (uint256 price, uint256 silver)
  {
    return SilverMarket.quote(PlanetConstants.getLevel(bytes32(planetHash)), tier, SilverPrice.get());
  }

  /**
   * @param planetHash 目标星球。等级决定档位，种类和空间加成不改价格和数量。
   * @param tier 0=20%，1=50%，2=80%，3=150% 的星云行星基础银上限
   */
  function buySilver(uint256 planetHash, uint8 tier, uint256 maxPrice, uint256 deadline)
    public onlyTrustedWorld whileGameOpen entryFee
  {
    if (block.timestamp > deadline) revert SilverOrderExpired(deadline);
    address pool = DFXStarConfig.getScoreStakingPool();
    if (pool == address(0)) revert DFXStarPoolNotConfigured();

    address paymentToken = DFXStarConfig.getPaymentToken();
    if (paymentToken == address(0)) revert PaymentTokenNotConfigured();

    address executor = _msgSender();
    if (Player.getIndex(executor) == 0) revert NotRegistered();

    address worldAddress = _world();
    DFUtils.tick(worldAddress);

    Planet memory planet = DFUtils.readJunkCheckedPlanet(worldAddress, planetHash);

    if (planet.owner != executor) revert NotPlanetOwner();
    if (planet.planetType == PlanetType.SPACETIME_RIP) revert BuySilverOnSpacetimeRip();
    if (planet.junkOwner != executor || planet.addJunkTick == 0) revert NotJunkOwner();

    (uint256 price, uint256 packageSilver) = SilverMarket.quote(uint8(planet.level), tier, SilverPrice.get());
    if (price > maxPrice) revert SilverPriceExceeded(price, maxPrice);

    if (planet.silverCap < planet.silver + packageSilver) {
      revert InsufficientPlanetSilverCapacity();
    }

    _distribute(IERC20(paymentToken), IDFXStarScoreStaking(pool), executor, price);

    planet.silver += packageSilver;
    planet.writeToStore();
    emit SilverPurchased(executor, planetHash, tier, price, packageSilver);
  }

  function _distribute(IERC20 token, IDFXStarScoreStaking pool, address buyer, uint256 price) private {
    if (pool.world() != trustedWorld) revert ScorePoolWorldMismatch();
    token.safeTransferFrom(buyer, address(this), price);
    if (pool.getTotalStakedAmount() == 0) {
      address community = DFXStarConfig.getCommunity();
      require(ICommunity(community).getCommunityToken() == address(token), "Community token mismatch");
      address calculator = ICommunity(community).rewardCalculator();
      token.forceApprove(calculator, price);
      IHourlyTickCalculator(calculator).inject(community, price);
      return;
    }

    uint256 burnAmount = (price * DFXStarConfig.getBurnBps()) / BPS_DENOMINATOR;
    if (burnAmount != 0) {
      token.safeTransfer(BURN_ADDRESS, burnAmount);
      SilverBurnStats.setTotalBurned(SilverBurnStats.getTotalBurned() + burnAmount);
    }
    uint256 reward = price - burnAmount;
    if (reward != 0) {
      token.forceApprove(address(pool), reward);
      pool.injectRewards(reward);
    }
  }
}
