// SPDX-License-Identifier: MIT
pragma solidity >=0.8.24;

import { Script } from "forge-std/Script.sol";
import { console } from "forge-std/console.sol";
import { StoreSwitch } from "@latticexyz/store/src/StoreSwitch.sol";
import { stdToml } from "forge-std/StdToml.sol";
import { Strings } from "@openzeppelin/contracts/utils/Strings.sol";
import { ResourceId, WorldResourceIdLib } from "@latticexyz/world/src/WorldResourceId.sol";
import { Systems } from "@latticexyz/world/src/codegen/tables/Systems.sol";
import { ArtifactPortalSystem } from "../src/systems/ArtifactPortalSystem.sol";
import { SilverPrice } from "codegen/tables/SilverPrice.sol";
import { BuySilverSystem } from "../src/systems/BuySilverSystem.sol";
import { BlsSeasonVerifier } from "libraries/BlsSeasonVerifier.sol";
import { SeasonProofConfig } from "codegen/tables/SeasonProofConfig.sol";
import { TestOnlySystem } from "systems/TestOnlySystem.sol";
import { StakeScoreSystem } from "../src/systems/StakeScoreSystem.sol";
import { DFXStarStakingLib } from "../src/lib/DFXStarStakingLib.sol";

import { IWorld } from "../src/codegen/world/IWorld.sol";
import { SpaceType, PlanetType, ArtifactRarity, PlanetStatus } from "../src/codegen/common.sol";
import { PlanetMetadata, PlanetMetadataData, Planet, PlanetData, PlanetOwner, PlanetConstants } from "../src/codegen/index.sol";
import { PlanetInitialResource, PlanetInitialResourceData } from "../src/codegen/index.sol";
import { UniverseConfig, UniverseConfigData, TempConfigSet, TempConfigSetData } from "../src/codegen/index.sol";
import { SpaceTypeConfig, SpaceTypeConfigData } from "../src/codegen/index.sol";
import { UniverseZoneConfig, UniverseZoneConfigData } from "../src/codegen/index.sol";
import { PlanetLevelConfig, PlanetTypeConfig } from "../src/codegen/index.sol";
import { SnarkConfig, SnarkConfigData, Ticker } from "../src/codegen/index.sol";
import { InnerCircle, InnerCircleData } from "../src/codegen/index.sol";
import { UpgradeConfig, UpgradeConfigData } from "../src/codegen/index.sol";
import { GuildConfig, GuildConfigData } from "../src/codegen/index.sol";
import { Round } from "../src/codegen/index.sol";
import { ArtifactNFT as ArtifactNFTTable } from "../src/codegen/index.sol";
import { GamePassNFT as GamePassNFTTable } from "../src/codegen/index.sol";
import { AtfInstallModule } from "../src/codegen/index.sol";
import { RevealedPlanet, PlanetBiomeConfig, PlanetBiomeConfigData, ArtifactConfig } from "../src/codegen/index.sol";
import { JunkConfig, JunkConfigData } from "../src/codegen/index.sol";
import { DFXStarConfig } from "../src/codegen/index.sol";
import { DFXStarConfigLib } from "../src/lib/DFXStarConfigLib.sol";
import { SilverPurchaseConfig } from "../src/codegen/index.sol";
import { SilverMarket } from "../src/lib/SilverMarket.sol";
import { ArtifactInstallModule } from "../src/modules/atfs/ArtifactInstallModule.sol";
import { installCannon } from "../src/modules/atfs/PhotoidCannon/CannonInstallLibrary.sol";
import { installWormhole } from "../src/modules/atfs/Wormhole/WormholeInstallLibrary.sol";
import { installBloomFilter } from "../src/modules/atfs/BloomFilter/BloomFilterInstallLibrary.sol";
import { installPinkBomb } from "../src/modules/atfs/PinkBomb/PinkBombInstallLibrary.sol";
import { IArtifactNFT } from "../src/tokens/IArtifactNFT.sol";
import { ArtifactNFT } from "../src/tokens/ArtifactNFT.sol";
import { AiproNftStake } from "../src/tokens/AiproNftStake.sol";
import { LocalAiproNft } from "../src/tokens/LocalAiproNft.sol";
import { LocalHandleRegistry } from "../src/tokens/LocalHandleRegistry.sol";
import { EntryFee } from "codegen/tables/EntryFee.sol";
import { Committee } from "nutbox/Committee.sol";
import { CommunityFactory } from "nutbox/CommunityFactory.sol";
import { HourlyTickCalculator } from "nutbox/calculators/HourlyTickCalculator.sol";
import { DFXStarScoreStakingFactory } from "nutbox/dapps/dfxstar-score-staking/DFXStarScoreStakingFactory.sol";
import { MintableERC20Factory } from "nutbox/community-token/MintableERC20Factory.sol";
import { MintableERC20 } from "nutbox/community-token/MintableERC20.sol";
import { RoundReads } from "./RoundReads.sol";
import { IMulticall3 } from "forge-std/interfaces/IMulticall3.sol";
import { Community } from "nutbox/Community.sol";

interface IGameCollection {
  function community() external view returns (address);
  function communityToken() external view returns (address);
}

contract PostDeploy is Script, RoundReads {
  using stdToml for string;
  using Strings for uint256;

  function run(address worldAddress) external {
    // Specify a store so that you can use tables directly in PostDeploy
    StoreSwitch.setStoreAddress(worldAddress);

    // Load the private key from the `PRIVATE_KEY` environment variable (in .env)
    uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");

    if (block.chainid == 56) {
      require(vm.envOr("DF_AIPRO", false) && !vm.envOr("DF_FORK", false), "BSC requires the AIPRO release profile");
    }
    if (block.chainid == 56 || vm.envOr("DF_AIPRO", false)) {
      string memory settings = vm.readFile("df.config.toml");
      require(!settings.readBool(".temp.b_skip_proof_check") && !settings.readBool(".test.set_planets"), "Test settings");
      require(settings.readUint(".snark.perlin_length_scale") == 8192, "Unexpected BLS map scale");
      require(settings.readUint(".snark.perlin_mirror_x") == 0 && settings.readUint(".snark.perlin_mirror_y") == 0, "Unexpected BLS map mirrors");
      require(settings.readAddress(".artifact_nft.address") == address(0) && settings.readBool(".artifact_nft.set_current_round"), "New artifact collection required");
      _verifyAssets(worldAddress);
    }
    if (bytes(vm.envOr("DF_BLS_VERIFIER_KEYS", string(""))).length > 0) {
      _checkNewMap(worldAddress);
    } else {
      require(SnarkConfig.getPlanetHashKey() == 0, "World map already initialized");
    }
    _checkRoundInterface(worldAddress);
    // Start broadcasting transactions from the deployer account
    vm.startBroadcast(deployerPrivateKey);

    // Set planet metadata
    _setPlanetMetadata(worldAddress);

    // configure the universe
    string memory tomlPath = "df.config.toml";
    string memory toml = vm.readFile(tomlPath);
    UniverseConfig.set(abi.decode(toml.parseRaw(".universe"), (UniverseConfigData)));
    TempConfigSet.set(abi.decode(toml.parseRaw(".temp"), (TempConfigSetData)));
    SpaceTypeConfig.set(abi.decode(toml.parseRaw(".space_type"), (SpaceTypeConfigData)));
    UniverseZoneConfig.set(abi.decode(toml.parseRaw(".universe_zone"), (UniverseZoneConfigData)));
    PlanetLevelConfig.set(abi.decode(toml.parseRaw(".planet_level.thresholds"), (uint32[])));
    PlanetBiomeConfig.set(abi.decode(toml.parseRaw(".planet_biome"), (PlanetBiomeConfigData)));
    for (uint256 i = 1; i <= uint8(type(SpaceType).max); i++) {
      for (uint256 j; j <= PlanetLevelConfig.length(); j++) {
        string memory key = string.concat(".planet_type.thresholds.", i.toString(), ".", j.toString());
        PlanetTypeConfig.set(SpaceType(uint8(i)), uint8(j), abi.decode(toml.parseRaw(key), (uint16[])));
      }
    }
    _configureSeasonProofs(toml);
    _initializeMap(toml, worldAddress);
    uint256 rate = toml.readUint(".ticker.rate");
    require(rate > 0 && rate <= type(uint32).max, "Invalid tick rate");
    Ticker.set(0, uint64(rate), 0, true);
    InnerCircle.set(abi.decode(toml.parseRaw(".inner_circle"), (InnerCircleData)));
    UpgradeConfig.set(abi.decode(toml.parseRaw(".upgrade_config"), (UpgradeConfigData)));
    GuildConfig.set(abi.decode(toml.parseRaw(".guild_config"), (GuildConfigData)));
    uint8[] memory indexes = abi.decode(toml.parseRaw(".artifact.indexes"), (uint8[]));
    for (uint256 i = 1; i <= uint8(type(ArtifactRarity).max); i++) {
      string memory key = string.concat(".artifact.", i.toString());
      ArtifactConfig.set(ArtifactRarity(i), indexes, abi.decode(toml.parseRaw(key), (uint16[])));
    }
    JunkConfig.set(abi.decode(toml.parseRaw(".junk_config"), (JunkConfigData)));
    uint8 roundNum = abi.decode(toml.parseRaw(".round.number"), (uint8));
    Round.set(roundNum);
    _registerArtifactPortal(IWorld(worldAddress));
    address artifactNftAddress = abi.decode(toml.parseRaw(".artifact_nft.address"), (address));
    if (artifactNftAddress == address(0)) {
      artifactNftAddress = address(new ArtifactNFT());
      _setArtifactNFTConfig(artifactNftAddress);
    }
    ArtifactNFTTable.set(artifactNftAddress);
    if (toml.readBool(".artifact_nft.set_current_round")) {
      IArtifactNFT(artifactNftAddress).setDF(roundNum, worldAddress);
    }
    _setSilverPurchaseConfig(toml);
    if (block.chainid == 31337 && !vm.envOr("DF_AIPRO", false) && !vm.envOr("DF_FORK", false)) {
      _registerLocalFixtures(IWorld(worldAddress));
    }
    _registerBuySilverSystem(worldAddress);
    // 付费铸造要扣本地 AIPRO，所以先建社区代币，再部署 NFT。
    _setDFXStarConfig(toml, worldAddress);
    if (toml.readAddress(".artifact_nft.address") == address(0)) {
      ArtifactNFT(artifactNftAddress).createMarket(DFXStarConfig.getPaymentToken());
      console.log("Artifact market:", address(ArtifactNFT(artifactNftAddress).market()));
    }
    _setGamePassConfig(toml, worldAddress);

    // set entry fee
    uint256 entryFee = toml.readUint(".entry_fee.value");
    if (entryFee > 0) EntryFee.set(entryFee);

    // deploy artifact install module
    ArtifactInstallModule artifactInstallModule = new ArtifactInstallModule();
    AtfInstallModule.set(address(artifactInstallModule));

    // install artifacts
    _installArtifacts(worldAddress);

    // set test planets
    if (toml.readBool(".test.set_planets")) {
      if (toml.readBool(".temp.b_skip_proof_check")) {
        _setTestPlanets(abi.decode(toml.parseRaw(".test_planets_fake"), (TestPlanet[])));
      } else {
        _setTestPlanets(abi.decode(toml.parseRaw(".test_planets"), (TestPlanet[])));
      }
    }

    // 记分根系统跑在 World 里，积分池只需要认 World 这一个管理员。
    IWorld(worldAddress).registerSystem(DFXStarStakingLib.stakeScoreSystemId(), new StakeScoreSystem(), true);

    // register fallback delegation of df namespace
    IWorld(worldAddress).registerNamespaceDelegation(
      WorldResourceIdLib.encodeNamespace("df"),
      WorldResourceIdLib.encode("sy", "df", "DfDelegationCtrl"),
      new bytes(0)
    );

    vm.stopBroadcast();
  }

  function _setPlanetMetadata(address worldAddress) internal {
    console.log("Setting planet metadata");
    IWorld(worldAddress).df__setPlanetMetadata(
      0,
      PlanetMetadataData(99, 160, 400, 100000, 417, 0, 0), // range, speed, defense, populationCap, populationGrowth, silverCap, silverGrowth
      0 // initialPopulationPercentage
    );

    IWorld(worldAddress).df__setPlanetMetadata(1, PlanetMetadataData(177, 160, 400, 400000, 833, 100000, 56), 1);
    IWorld(worldAddress).df__setPlanetMetadata(2, PlanetMetadataData(315, 160, 300, 1600000, 1250, 500000, 167), 2);
    IWorld(worldAddress).df__setPlanetMetadata(3, PlanetMetadataData(591, 160, 300, 6000000, 1667, 2500000, 417), 3);
    IWorld(worldAddress).df__setPlanetMetadata(4, PlanetMetadataData(1025, 160, 300, 25000000, 2083, 12000000, 833), 4);
    IWorld(worldAddress).df__setPlanetMetadata(
      5,
      PlanetMetadataData(1734, 160, 200, 100000000, 2500, 50000000, 1667),
      5
    );
    IWorld(worldAddress).df__setPlanetMetadata(
      6,
      PlanetMetadataData(2838, 160, 200, 300000000, 2917, 100000000, 2778),
      7
    );
    IWorld(worldAddress).df__setPlanetMetadata(
      7,
      PlanetMetadataData(4414, 160, 200, 500000000, 3333, 200000000, 2778),
      10
    );
    IWorld(worldAddress).df__setPlanetMetadata(
      8,
      PlanetMetadataData(6306, 160, 200, 700000000, 3750, 300000000, 2778),
      20
    );
    IWorld(worldAddress).df__setPlanetMetadata(
      9,
      PlanetMetadataData(8829, 160, 200, 800000000, 4167, 400000000, 2778),
      25
    );
  }

  struct TestPlanet {
    int32 x;
    int32 y;
    bytes32 planetHash;
    address owner;
    uint64 lastUpdateTick;
    uint8 perlin;
    uint8 level;
    PlanetType planetType;
    SpaceType spaceType;
    uint64 population;
    uint64 silver;
    uint24 upgrades;
  }

  function _setTestPlanets(TestPlanet[] memory planets) internal {
    console.log("Dropping test planets");
    for (uint256 i; i < planets.length; i++) {
      PlanetConstants.set(
        planets[i].planetHash,
        planets[i].perlin,
        planets[i].level,
        planets[i].planetType,
        planets[i].spaceType
      );
      Planet.set(
        planets[i].planetHash,
        planets[i].lastUpdateTick,
        planets[i].population,
        planets[i].silver,
        planets[i].upgrades,
        false
      );
      PlanetOwner.set(planets[i].planetHash, planets[i].owner);
      if (planets[i].owner != address(0)) {
        SilverMarket.noteCapture(planets[i].level);
      }
      RevealedPlanet.set(planets[i].planetHash, planets[i].x, planets[i].y, planets[i].owner);
    }
  }

  function _installArtifacts(address worldAddress) internal {
    console.log("Installing artifacts");
    uint256 index = installCannon(worldAddress);
    console.log("Installed cannon with index", index);
    index = installWormhole(worldAddress);
    console.log("Installed wormhole with index", index);
    index = installBloomFilter(worldAddress);
    console.log("Installed bloom filter with index", index);
    index = installPinkBomb(worldAddress);
    console.log("Installed pinkbomb with index", index);
  }

  function _registerLocalFixtures(IWorld world) private {
    ResourceId id = WorldResourceIdLib.encode("sy", "df", "TestOnlySystem");
    world.registerSystem(id, new TestOnlySystem(), false);
    world.registerFunctionSelector(id, "createPlanet(uint256,address,uint8,uint8,uint8,uint8,uint64,uint64,uint24)");
    world.registerFunctionSelector(id, "setPlanetJunkOwner(uint256,address,uint256)");
    world.registerFunctionSelector(id, "revealPlanetByAdmin(uint256,int256,int256)");
    world.registerFunctionSelector(id, "safeSetOwner(address,uint256[2],uint256[2][2],uint256[2],uint256[9])");
    world.registerFunctionSelector(id, "addGPTTokens(address,uint256)");
    world.registerFunctionSelector(id, "setDFXStarConfig(address,address,address,address,address)");
    world.registerFunctionSelector(id, "addMaterial(uint256,uint8,uint256)");
  }

  function _registerArtifactPortal(IWorld world) internal {
    ResourceId id = WorldResourceIdLib.encode("sy", "df", "ArtifactPortalSy");
    world.registerSystem(id, new ArtifactPortalSystem(address(world)), true);
    world.registerFunctionSelector(id, "depositArtifact(uint256,uint256)");
    world.registerFunctionSelector(id, "withdrawArtifact(uint256,uint256)");
    world.registerFunctionSelector(id, "finalArtifactOwner(uint256,uint256)");
  }

  function _registerBuySilverSystem(address worldAddress) internal {
    IWorld world = IWorld(worldAddress);
    ResourceId systemId = WorldResourceIdLib.encode("sy", "df", "BuySilverSystem");
    world.registerSystem(systemId, new BuySilverSystem(worldAddress), true);
    world.registerFunctionSelector(systemId, "buySilver(uint256,uint8,uint256,uint256)");
    world.registerFunctionSelector(systemId, "updateSilverPriceBps(uint32)");
    SilverPrice.set(SilverMarket.DEFAULT_BPS);
    world.registerFunctionSelector(systemId, "quoteBuySilver(uint256,uint8)");
    world.registerFunctionSelector(systemId, "trustedWorld()");
  }

  function _configureSeasonProofs(string memory toml) internal {
    string memory path = vm.envOr("DF_BLS_VERIFIER_KEYS", string(""));
    uint256 roundNumber = toml.readUint(".round.number");
    if (bytes(path).length == 0) {
      require(!vm.envOr("DF_AIPRO", false) && block.chainid != 56, "New BSC season requires BLS keys");
      return;
    }
    require(block.chainid == 31337 || roundNumber > 1, "BLS is only for a new season");
    require(toml.readUint(".universe.a_sparsity") == 16384, "Unexpected BLS planet rarity");
    require(!toml.readBool(".temp.b_skip_proof_check"), "BLS needs proof verification");
    require(!toml.readBool(".test.set_planets"), "Do not seed BLS from the old map");

    string memory manifest = vm.readFile(path);
    require(!vm.parseJsonBool(manifest, ".benchmarkOnly") || block.chainid == 31337, "Benchmark keys are local only");
    bytes[4] memory keys = [
      vm.parseJsonBytes(manifest, ".init"),
      vm.parseJsonBytes(manifest, ".move"),
      vm.parseJsonBytes(manifest, ".reveal"),
      vm.parseJsonBytes(manifest, ".biomebase")
    ];
    SeasonProofConfig.set(address(new BlsSeasonVerifier(keys)));
  }

  function _checkNewMap(address world) internal {
    IMulticall3.Call3[] memory calls = new IMulticall3.Call3[](3);
    calls[1] = _row(world, Ticker._tableId, new bytes32[](0));
    calls[2] = _row(world, SnarkConfig._tableId, new bytes32[](0));
    IMulticall3.Result[] memory state = _read(calls);
    require(keccak256(_data(state[1], 25)) == keccak256(new bytes(25)), "BLS is only for a fresh World");
    require(keccak256(_data(state[2], 34)) == keccak256(new bytes(34)), "World map already initialized");
  }

  function _initializeMap(string memory toml, address world) internal {
    uint256 scale = toml.readUint(".snark.perlin_length_scale");
    require(scale > 0 && scale <= 8192 && (scale & (scale - 1)) == 0, "Invalid Perlin scale");
    uint256 mirrorX = toml.readUint(".snark.perlin_mirror_x");
    uint256 mirrorY = toml.readUint(".snark.perlin_mirror_y");
    require(mirrorX <= 1 && mirrorY <= 1, "Invalid mirror flags");

    // Randomness is generated once in the deployment script, before the map is published.
    // Use three disjoint 48-bit slices with distinct prefixes, all safe JS integers.
    uint256 seed = uint256(keccak256(abi.encode(block.chainid, world, vm.randomUint())));
    SnarkConfigData memory config = SnarkConfigData({
      planetHashKey: uint64(1 << 48) | uint48(seed),
      spaceTypeKey: uint64(2 << 48) | uint48(seed >> 48),
      biomeBaseKey: uint64(3 << 48) | uint48(seed >> 96),
      perlinLengthScale: uint64(scale),
      perlinMirrorX: uint8(mirrorX),
      perlinMirrorY: uint8(mirrorY)
    });
    SnarkConfig.set(config);
    console.log("planetHashKey", config.planetHashKey);
    console.log("spaceTypeKey", config.spaceTypeKey);
    console.log("biomeBaseKey", config.biomeBaseKey);
    console.log("perlinLengthScale", scale);
  }

  function _checkRoundInterface(address world) internal {
    IMulticall3.Call3[] memory calls = new IMulticall3.Call3[](3);
    calls[1] = IMulticall3.Call3(world, false, abi.encodeWithSignature("df__gameEnded()"));
    calls[2] = _row(world, GamePassNFTTable._tableId, new bytes32[](0));
    IMulticall3.Result[] memory rows = _read(calls);
    require(!abi.decode(rows[1].returnData, (bool)), "Round already ended");
    require(address(bytes20(_data(rows[2], 20))) == address(0), "Locker already installed");
  }

  function _verifyAssets(address world) internal {
    bool live = vm.envOr("DF_AIPRO", false);
    string memory cfg = vm.readFile(live ? "df.aipro.toml" : "df.config.toml");
    address nft = cfg.readAddress(live ? ".aipro.nft" : ".game_pass.nft_address");
    address community = cfg.readAddress(live ? ".aipro.community" : ".dfxstar.community");
    address token = cfg.readAddress(live ? ".aipro.token" : ".dfxstar.payment_token");
    address factory = vm.envOr("DF_STAKE_FACTORY",cfg.readAddress(live ? ".aipro.factory" : ".dfxstar.staking_factory"));
    require(factory.code.length > 0, "World-aware factory required");
    IMulticall3.Call3[] memory calls = new IMulticall3.Call3[](7);
    calls[1] = IMulticall3.Call3(nft, false, abi.encodeCall(IGameCollection.community, ()));
    calls[2] = IMulticall3.Call3(nft, false, abi.encodeCall(IGameCollection.communityToken, ()));
    calls[3] = IMulticall3.Call3(factory, false, abi.encodeWithSignature("poolOfWorld(address)", world));
    calls[4] = IMulticall3.Call3(community, false, abi.encodeCall(Community.getCommunityToken, ()));
    calls[5] = IMulticall3.Call3(token, false, abi.encodeWithSignature("decimals()"));
    calls[6] = IMulticall3.Call3(factory, false, abi.encodeWithSignature("stakeLifecycleVersion()"));
    IMulticall3.Result[] memory results = _read(calls);
    require(abi.decode(results[6].returnData, (uint256)) == 3, "Upgrade DFX factory before opening");
    require(abi.decode(results[5].returnData, (uint8)) == 18, "Unexpected token precision");
    require(abi.decode(results[1].returnData, (address)) == community, "NFT community mismatch");
    require(abi.decode(results[2].returnData, (address)) == token, "NFT token mismatch");
    require(abi.decode(results[3].returnData, (address)) == address(0), "World already bound");
    require(abi.decode(results[4].returnData, (address)) == token, "community token mismatch");
  }

  function _setDFXStarConfig(string memory toml, address worldAddress) internal {
    address scoreStakingPool = toml.readAddress(".dfxstar.score_staking_pool");
    address paymentToken = toml.readAddress(".dfxstar.payment_token");
    address stakingFactory = toml.readAddress(".dfxstar.staking_factory");
    address community = toml.readAddress(".dfxstar.community");
    if (vm.envOr("DF_AIPRO", false)) {
      string memory live = vm.readFile("df.aipro.toml");
      paymentToken = live.readAddress(".aipro.token");
      community = live.readAddress(".aipro.community");
      stakingFactory = vm.envOr("DF_STAKE_FACTORY",live.readAddress(".aipro.factory"));
      scoreStakingPool = address(0);
    }
    // df 命名空间的系统是普通 call，扣款的是系统合约，不是 World。
    address buySilverSystem = Systems.getSystem(WorldResourceIdLib.encode("sy", "df", "BuySilverSystem"));

    if (scoreStakingPool != address(0)) {
      require(scoreStakingPool.code.length > 0, "Configured pool has no code");
    }
    // 配置里写的是主网地址。这条链上没有代码时，部署本地的 AIPRO 社区，不能把空地址写进表。
    // 分叉上这些合约已经有代码，就沿用，不另建社区。
    bool configuredLive = paymentToken.code.length > 0 && community.code.length > 0 && stakingFactory.code.length > 0;
    if (block.chainid == 56 || vm.envOr("DF_AIPRO", false)) require(configuredLive, "Missing Nutbox deployment");
    if (!configuredLive) {
      require(scoreStakingPool == address(0), "Incomplete pool configuration");
      console.log("DFXStar: configured AIPRO stack has no code, bootstrapping local Nutbox...");
      uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
      address deployer = vm.addr(deployerPrivateKey);
      NutboxAddresses memory addrs = _bootstrapNutbox(deployer, worldAddress);
      scoreStakingPool = addrs.pool;
      paymentToken = addrs.paymentToken;
      stakingFactory = addrs.dfxFactory;
      community = addrs.community;
      Committee(payable(addrs.committee)).adminAddFeeFreeAddress(worldAddress);
      console.log("DFXStar: local Nutbox bootstrap complete");
    } else if (scoreStakingPool == address(0)) {
      console.log("DFXStar: existing community set, pool is created later by AddAIPRODFXStarPool");
    }

    if (scoreStakingPool != address(0) || paymentToken != address(0)) {
      // 有质押时默认销毁 20%。管理员之后用 updateSilverBurnBps 改。
      if (block.chainid == 56 || vm.envOr("DF_AIPRO", false)) {
        require(scoreStakingPool == address(0), "Each round needs a new pool");
      }
      DFXStarConfigLib.set(worldAddress, scoreStakingPool, paymentToken, stakingFactory, community, buySilverSystem, 2000);
      console.log("DFXStar: config set");
      console.log("  BuySilverSystem:", buySilverSystem);
    }
  }

  struct NutboxAddresses {
    address committee;
    address communityFactory;
    address calculator;
    address dfxFactory;
    address community;
    address paymentToken;
    address pool;
  }

  function _bootstrapNutbox(address owner, address worldAddress) internal returns (NutboxAddresses memory addrs) {
    // 1. Deploy Committee (all fees = 0 for local testing)
    Committee committee = new Committee(payable(owner));
    committee.adminSetCreateCommunityFee(0);
    committee.adminSetCommunitySettingsFee(0);
    committee.adminSetPoolOperationFee(0);
    addrs.committee = address(committee);
    console.log("  Committee:", addrs.committee);

    // 2. Deploy MintableERC20Factory
    MintableERC20Factory mintableFactory = new MintableERC20Factory();
    committee.adminAddContract(address(mintableFactory));
    console.log("  MintableERC20Factory:", address(mintableFactory));

    // 3. Deploy CommunityFactory
    CommunityFactory communityFactory = new CommunityFactory(address(committee));
    addrs.communityFactory = address(communityFactory);
    console.log("  CommunityFactory:", addrs.communityFactory);

    // 4. 与 AIPRO 社区相同：HourlyTickCalculator，空的 distribution policy。
    HourlyTickCalculator calculator = new HourlyTickCalculator(address(communityFactory));
    committee.adminAddContract(address(calculator));
    addrs.calculator = address(calculator);
    console.log("  HourlyTickCalculator:", addrs.calculator);

    // 5. Deploy DFXStarScoreStakingFactory
    DFXStarScoreStakingFactory dfxFactory = new DFXStarScoreStakingFactory(address(communityFactory));
    committee.adminAddContract(address(dfxFactory));
    addrs.dfxFactory = address(dfxFactory);
    console.log("  DFXStarScoreStakingFactory:", addrs.dfxFactory);

    // 6. 本地代币用 AIPRO 这个名字，总量 10 亿，全部铸给部署者。主网那枚代币在这条链上没有代码。
    bytes memory tokenMeta = _encodeTokenMeta("AIPRO", "AIPRO", 1_000_000_000 ether, owner);

    address communityAddr = communityFactory.createCommunity(
      true, // isMintable
      address(0), // communityToken = 0 → auto-create via factory
      address(mintableFactory),
      tokenMeta,
      address(calculator),
      bytes("")
    );
    addrs.community = communityAddr;
    console.log("  AIPRO Community:", addrs.community);

    // 7. 社区代币就是买银和注入用的 AIPRO。
    addrs.paymentToken = Community(payable(communityAddr)).getCommunityToken();
    console.log("  AIPRO Token:", addrs.paymentToken);

    // Authorize exactly this community and factory in the World before creating its pool.
    DFXStarConfigLib.set(worldAddress, address(0), addrs.paymentToken, addrs.dfxFactory, communityAddr,
      Systems.getSystem(WorldResourceIdLib.encode("sy", "df", "BuySilverSystem")), 2000);

    // 8. 主网 DFX 池的比例是 0，每小时释放分给另外三个池。这里没有那三个池的工厂。
    // 比例总和必须是 10000 或 0，所以这个唯一的池拿满 10000。计算器的 policy 仍是空的，不会自动释放。
    uint16[] memory ratios = new uint16[](1);
    ratios[0] = 10000;
    // meta 里的 World 会写进池子，之后不能改。记分只认这个地址。
    Community(payable(communityAddr))
      .adminAddPool("DFXStar Score Staking", ratios, address(dfxFactory), abi.encode(worldAddress));

    // 9. Get pool address
    addrs.pool = Community(payable(communityAddr)).activedPools(0);
    console.log("  DFXStar Pool:", addrs.pool);
  }

  function _encodeTokenMeta(
    string memory name,
    string memory symbol,
    uint256 supply,
    address owner
  ) internal pure returns (bytes memory) {
    bytes memory nameBytes = bytes(name);
    bytes memory symbolBytes = bytes(symbol);
    bytes memory meta = new bytes(1 + nameBytes.length + 1 + symbolBytes.length + 32 + 20);
    uint256 offset = 0;
    meta[offset++] = bytes1(uint8(nameBytes.length));
    for (uint256 i = 0; i < nameBytes.length; i++) {
      meta[offset++] = nameBytes[i];
    }
    meta[offset++] = bytes1(uint8(symbolBytes.length));
    for (uint256 i = 0; i < symbolBytes.length; i++) {
      meta[offset++] = symbolBytes[i];
    }
    bytes32 supplyBytes = bytes32(supply);
    for (uint256 i = 0; i < 32; i++) {
      meta[offset++] = supplyBytes[i];
    }
    // owner address (20 bytes, left-padded to 32 in the contract but we write last 20)
    for (uint256 i = 0; i < 20; i++) {
      meta[offset++] = bytes1(uint8(uint160(owner) >> (8 * (19 - i))));
    }
    return meta;
  }

  /// @dev 旧的三档全局表。购银已改读 SilverMarket，这里只是继续把配置写入，避免旧部署脚本缺字段。
  function _setSilverPurchaseConfig(string memory toml) internal {
    uint256[3] memory tierPrices;
    uint256[3] memory tierSilverAmounts;
    tierPrices[0] = toml.readUint(".silver_purchase.tier_0_price") * 1 ether;
    tierPrices[1] = toml.readUint(".silver_purchase.tier_1_price") * 1 ether;
    tierPrices[2] = toml.readUint(".silver_purchase.tier_2_price") * 1 ether;
    tierSilverAmounts[0] = toml.readUint(".silver_purchase.tier_0_silver") * 1000;
    tierSilverAmounts[1] = toml.readUint(".silver_purchase.tier_1_silver") * 1000;
    tierSilverAmounts[2] = toml.readUint(".silver_purchase.tier_2_silver") * 1000;
    SilverPurchaseConfig.setTierPrices(tierPrices);
    SilverPurchaseConfig.setTierSilverAmounts(tierSilverAmounts);
  }

  function _setGamePassConfig(string memory toml, address worldAddress) internal {
    address nftAddress = toml.readAddress(".game_pass.nft_address");
    address handleRegistry = toml.readAddress(".game_pass.handle_registry");

    if (vm.envOr("DF_AIPRO", false)) {
      nftAddress = vm.readFile("df.aipro.toml").readAddress(".aipro.nft");
    }
    if (block.chainid == 56 || vm.envOr("DF_AIPRO", false)) {
      require(nftAddress.code.length > 0 && handleRegistry.code.length > 0, "Missing NFT deployment");
    }
    // 本地 anvil 上没有主网合约。登记处要先于 NFT，因为铸造时要读 handle。
    if (handleRegistry == address(0) || handleRegistry.code.length == 0) {
      handleRegistry = address(new LocalHandleRegistry());
      console.log("Local handle registry:", handleRegistry);
    }
    if (nftAddress == address(0) || nftAddress.code.length == 0) {
      address paymentToken = DFXStarConfig.getPaymentToken();
      require(paymentToken.code.length > 0, "AIPRO token required");
      nftAddress = address(new LocalAiproNft(paymentToken, handleRegistry));
      console.log("Local AIPRO NFT:", nftAddress);
    }

    AiproNftStake locker = new AiproNftStake(nftAddress, handleRegistry, worldAddress);
    GamePassNFTTable.set(address(locker));
    console.log("Game pass locker:", address(locker));
  }

  function _setArtifactNFTConfig(address artifactNftAddress) internal {
    require(artifactNftAddress != address(0), "artifactNftAddress is not set");
    ArtifactNFT nft = ArtifactNFT(artifactNftAddress);
    uint8[] memory artifactTypeIndexes = new uint8[](5);
    string[] memory artifactTypeNames = new string[](5);

    artifactTypeIndexes[3] = 1;
    artifactTypeNames[3] = "Pink Bomb";

    artifactTypeIndexes[1] = 5;
    artifactTypeNames[1] = "Wormhole";

    artifactTypeIndexes[2] = 4;
    artifactTypeNames[2] = "Bloom Filter";

    artifactTypeIndexes[0] = 6;
    artifactTypeNames[0] = "Photoid Cannon";

    nft.bulkSetArtifactTypeNames(artifactTypeIndexes, artifactTypeNames);

    uint8[] memory artifactRarityIndexes = new uint8[](5);
    string[] memory artifactRarityNames = new string[](5);

    artifactRarityIndexes[0] = 1;
    artifactRarityNames[0] = "COMMON";

    artifactRarityIndexes[1] = 2;
    artifactRarityNames[1] = "RARE";

    artifactRarityIndexes[2] = 3;
    artifactRarityNames[2] = "EPIC";

    artifactRarityIndexes[3] = 4;
    artifactRarityNames[3] = "LEGENDARY";

    artifactRarityIndexes[4] = 5;
    artifactRarityNames[4] = "MYTHIC";

    nft.bulkSetArtifactRarityNames(artifactRarityIndexes, artifactRarityNames);

    uint8[] memory biomeIndexes = new uint8[](10);
    string[] memory biomeNames = new string[](10);

    biomeIndexes[0] = 1;
    biomeNames[0] = "OCEAN";

    biomeIndexes[1] = 2;
    biomeNames[1] = "FOREST";

    biomeIndexes[2] = 3;
    biomeNames[2] = "GRASSLAND";

    biomeIndexes[3] = 4;
    biomeNames[3] = "TUNDRA";

    biomeIndexes[4] = 5;
    biomeNames[4] = "SWAMP";

    biomeIndexes[5] = 6;
    biomeNames[5] = "DESERT";

    biomeIndexes[6] = 7;
    biomeNames[6] = "ICE";

    biomeIndexes[7] = 8;
    biomeNames[7] = "WASTELAND";

    biomeIndexes[8] = 9;
    biomeNames[8] = "LAVA";

    biomeIndexes[9] = 10;
    biomeNames[9] = "CORRUPTED";

    nft.bulkSetBiomeNames(biomeIndexes, biomeNames);
  }
}
