// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;

import { IERC721 } from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import { IERC721Receiver } from "@openzeppelin/contracts/token/ERC721/IERC721Receiver.sol";
import { IBinanceHandle } from "./IBinanceHandle.sol";
import { IGamePassNFT } from "./IGamePassNFT.sol";

import { IBaseWorld } from "@latticexyz/world/src/codegen/interfaces/IBaseWorld.sol";
import { DFXStarStakingLib } from "libraries/DFXStarStakingLib.sol";
import { StakeScoreSystem } from "systems/StakeScoreSystem.sol";

interface IRoundWorld {
  function df__gameEnded() external view returns (bool);
}

contract AiproNftStake is IERC721Receiver, IGamePassNFT {
  IRoundWorld public immutable world;
  error RoundEnded();
  error InvalidBeneficiary();
  error PlayerAlreadyStaked();
  error TokenAlreadyStaked();
  error NotStaker();
  error UnknownNft();

  IERC721 public immutable nft;
  IBinanceHandle public immutable handleRegistry;

  mapping(uint256 tokenId => address player) public stakerOf;
  mapping(address player => uint256 tokenId) public stakedTokenOf;

  mapping(uint256 tokenId => address beneficiary) public beneficiaryOf;
  mapping(address beneficiary => uint256 tokenId) public sponsoredTokenOf;

  event Staked(uint256 indexed tokenId, address indexed player, address indexed beneficiary);
  event Withdrawn(uint256 indexed tokenId, address indexed player);

  constructor(address nft_, address handleRegistry_, address world_) {
    require(world_.code.length > 0, "world required");
    world = IRoundWorld(world_);
    require(nft_ != address(0), "nft required");
    require(handleRegistry_ != address(0), "handle registry required");
    nft = IERC721(nft_);
    handleRegistry = IBinanceHandle(handleRegistry_);
  }

  function stake(uint256 tokenId, address beneficiary) public {
    if (beneficiary == address(0)) revert InvalidBeneficiary();
    if (isPlayerInActiveSeason(beneficiary)) revert PlayerAlreadyStaked();
    if (world.df__gameEnded()) revert RoundEnded();
    // tokenId 可以是 0，所以用质押关系判断，不用「编号是否为 0」。
    if (stakerOf[stakedTokenOf[msg.sender]] == msg.sender) revert PlayerAlreadyStaked();
    if (stakerOf[tokenId] != address(0)) revert TokenAlreadyStaked();

    stakerOf[tokenId] = msg.sender;
    stakedTokenOf[msg.sender] = tokenId;

    nft.safeTransferFrom(msg.sender, address(this), tokenId);
    beneficiaryOf[tokenId] = beneficiary;
    sponsoredTokenOf[beneficiary] = tokenId;
    _sync(beneficiary);
    emit Staked(tokenId, msg.sender, beneficiary);
  }

  function withdraw(uint256 tokenId) public {
    address player = stakerOf[tokenId];
    if (player != msg.sender) revert NotStaker();

    address beneficiary = beneficiaryOf[tokenId];
    delete beneficiaryOf[tokenId];
    delete sponsoredTokenOf[beneficiary];
    delete stakerOf[tokenId];
    delete stakedTokenOf[player];

    _sync(beneficiary);
    nft.safeTransferFrom(address(this), player, tokenId);
    emit Withdrawn(tokenId, player);
  }

  /// @dev 按受益人判断矿池资格，取回权仍归质押人。
  function isPlayerInActiveSeason(address player) public view returns (bool) {
    return player != address(0) && beneficiaryOf[sponsoredTokenOf[player]] == player;
  }

  function _sync(address beneficiary) private {
    IBaseWorld(address(world)).call(
      DFXStarStakingLib.stakeScoreSystemId(),
      abi.encodeCall(StakeScoreSystem.syncNftStake, (beneficiary))
    );
  }

  function onERC721Received(address operator, address from, uint256 id, bytes calldata) external view returns (bytes4) {
    if (msg.sender != address(nft) || operator != address(this) || stakerOf[id] != from) revert UnknownNft();
    return IERC721Receiver.onERC721Received.selector;
  }
}
