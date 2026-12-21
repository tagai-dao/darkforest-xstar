// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;

import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { SafeERC20 } from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import { IERC721 } from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import { ReentrancyGuard } from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import { EnumerableSet } from "@openzeppelin/contracts/utils/structs/EnumerableSet.sol";

import { Math } from "@openzeppelin/contracts/utils/math/Math.sol";
import { IStoreRead } from "@latticexyz/store/src/IStoreRead.sol";
import { NamespaceOwner } from "@latticexyz/world/src/codegen/tables/NamespaceOwner.sol";
import { WorldResourceIdLib } from "@latticexyz/world/src/WorldResourceId.sol";
import { ResourceId } from "@latticexyz/store/src/ResourceId.sol";

interface ISeasonCollection {
  function seasonWorld() external view returns (address);
}

/// Fixed-price escrow. The df namespace owner may adjust the burn rate only.
contract ArtifactMarket is ReentrancyGuard {
  using SafeERC20 for IERC20;
  using EnumerableSet for EnumerableSet.UintSet;

  address public constant BURN = 0x000000000000000000000000000000000000dEaD;
  IERC721 public immutable collection;
  IERC20 public immutable paymentToken;
  uint256 public totalBurned;
  uint256 private serial;

  struct Listing {
    address seller;
    uint256 price;
    uint256 nonce;
  }
  mapping(uint256 => Listing) public listings;
  EnumerableSet.UintSet private active;
  uint16 public burnBps = 500;
  event BurnBpsUpdated(uint16 previousBps, uint16 newBps);
  error InvalidBurnBps();
  error NotGameOwner();

  event Listed(uint256 indexed id, address indexed seller, uint256 price, uint256 nonce);
  event Cancelled(uint256 indexed id, address indexed seller, uint256 nonce);
  event Sold(
    uint256 indexed id, address indexed seller, address indexed buyer, uint256 price, uint256 burned, uint256 nonce
  );
  error InvalidPrice();
  error NotOwner();
  error StaleListing();
  error SelfPurchase();

  constructor(address nft, address token) {
    require(nft.code.length != 0 && token.code.length != 0 && nft != token, "Invalid market pair");
    collection = IERC721(nft);
    paymentToken = IERC20(token);
  }

  // Resolve the same owner used by AdminSystem, including governance transfers.
  function owner() public view returns (address) {
    bytes32[] memory keys = new bytes32[](1);
    keys[0] = ResourceId.unwrap(WorldResourceIdLib.encodeNamespace("df"));
    address world = ISeasonCollection(address(collection)).seasonWorld();
    return
      address(bytes20(IStoreRead(world).getStaticField(NamespaceOwner._tableId, keys, 0, NamespaceOwner._fieldLayout)));
  }

  function setBurnBps(uint16 next) external {
    if (msg.sender != owner()) revert NotGameOwner();
    if (next > 10_000) revert InvalidBurnBps();
    emit BurnBpsUpdated(burnBps, next);
    burnBps = next;
  }

  function listingCount() external view returns (uint256) {
    return active.length();
  }

  function listingAt(uint256 index) external view returns (uint256) {
    return active.at(index);
  }

  function list(uint256 id, uint256 price) external nonReentrant {
    // Preserve the existing 16-decimal price precision.
    if (price == 0 || price % 100 != 0) revert InvalidPrice();
    if (collection.ownerOf(id) != msg.sender) revert NotOwner();
    collection.transferFrom(msg.sender, address(this), id);
    listings[id] = Listing(msg.sender, price, ++serial);
    active.add(id);
    emit Listed(id, msg.sender, price, serial);
  }

  function cancel(uint256 id) external nonReentrant {
    Listing memory offer = listings[id];
    if (msg.sender != offer.seller) revert NotOwner();
    delete listings[id];
    active.remove(id);
    // Return only to the original holder, including smart wallets without a receiver hook.
    collection.transferFrom(address(this), msg.sender, id);
    emit Cancelled(id, msg.sender, offer.nonce);
  }

  function buy(uint256 id, uint256 price, uint256 nonce) external nonReentrant {
    Listing memory offer = listings[id];
    if (offer.seller == address(0) || offer.price != price || offer.nonce != nonce) revert StaleListing();
    if (msg.sender == offer.seller) revert SelfPurchase();
    delete listings[id];
    active.remove(id);
    // Apply the current rate to all listings. Fractional wei stay with the seller.
    uint256 fee = Math.mulDiv(price, burnBps, 10_000);
    totalBurned += fee;
    if (price > fee) paymentToken.safeTransferFrom(msg.sender, offer.seller, price - fee);
    if (fee > 0) paymentToken.safeTransferFrom(msg.sender, BURN, fee);
    collection.safeTransferFrom(address(this), msg.sender, id);
    emit Sold(id, offer.seller, msg.sender, price, fee, nonce);
  }
}
