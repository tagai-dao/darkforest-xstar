// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;

import { Script } from "forge-std/Script.sol";
import { console2 } from "forge-std/console2.sol";
import { IWorld } from "codegen/world/IWorld.sol";
import { WorldResourceIdLib } from "@latticexyz/world/src/WorldResourceId.sol";
import { StoreSwitch } from "@latticexyz/store/src/StoreSwitch.sol";
import { EntryFee, GamePassNFT, FeeRecipient } from "codegen/index.sol";
import { PlanetType, SpaceType } from "codegen/common.sol";
import { AiproNftStake } from "tokens/AiproNftStake.sol";
import { LocalAiproNft } from "tokens/LocalAiproNft.sol";
import { LocalHandleRegistry } from "tokens/LocalHandleRegistry.sol";
import { VerifyMoveBls } from "./VerifyMoveBls.sol";
import { MoveBlsSystem } from "./generated/MoveBlsSystem.sol";

contract Setup is Script {
  function run(address worldAddress, uint256 source, uint256 target, uint8 perlin) external {
    require(block.chainid == 31337, "Local benchmark only");
    StoreSwitch.setStoreAddress(worldAddress);
    IWorld world = IWorld(worldAddress);
    // The public second Anvil account is a normal player in the local fixture.
    uint256 playerKey = 0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d;
    address player = vm.addr(playerKey);
    AiproNftStake locker = AiproNftStake(GamePassNFT.get());
    LocalAiproNft nft = LocalAiproNft(address(locker.nft()));
    uint256 price = nft.communityTokenPrice();
    vm.startBroadcast();
    VerifyMoveBls verifier = new VerifyMoveBls();
    world.registerSystem(WorldResourceIdLib.encode("sy", "df", "VerifyMoveBls"), verifier, false);
    MoveBlsSystem move = new MoveBlsSystem();
    world.registerSystem(WorldResourceIdLib.encode("sy", "df", "MoveSystem"), move, true);
    world.grantAccess(WorldResourceIdLib.encode("sy", "df", "PlanetWriteSyste"), address(move));
    world.grantAccess(WorldResourceIdLib.encode("sy", "df", "VerifyMoveBls"), address(move));
    world.registerFunctionSelector(
      WorldResourceIdLib.encode("sy", "df", "MoveSystem"),
      "moveBls(bytes,(uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256),uint256,uint256,uint256,(uint8,uint256)[])"
    );
    LocalHandleRegistry(address(locker.handleRegistry())).setHandle(player, "bls-fixture");
    require(nft.paymentToken().transfer(player, price), "Could not fund local player");
    EntryFee.set(1e12);
    FeeRecipient.set(address(0xBEEF));
    (bool funded, ) = address(0xBEEF).call{value: 1 wei}("");
    require(funded, "Could not fund local fee recipient");
    world.df__unpause();
    world.df__createPlanet(source, player, perlin, 1, PlanetType.PLANET, SpaceType.NEBULA, 300000, 10000, 0);
    world.df__createPlanet(target, player, perlin, 1, PlanetType.PLANET, SpaceType.NEBULA, 200000, 10000, 0);
    vm.stopBroadcast();
    vm.startBroadcast(playerKey);
    require(nft.paymentToken().approve(address(nft), price), "Could not approve local NFT mint");
    uint256 tokenId = nft.mint{value: nft.nativePrice()}(0);
    nft.approve(address(locker), tokenId);
    locker.stake(tokenId);
    vm.stopBroadcast();
    require(locker.isPlayerInActiveSeason(player), "Game Pass was not staked");
    console2.log("BLS verifier", address(verifier));
    console2.log("BLS move system", address(move));
  }
}
