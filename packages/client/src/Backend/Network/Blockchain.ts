// These are loaded as URL paths by a webpack loader
// import diamondContractAbiUrl from "@df/contracts/abis/DarkForest.json";
import type { EthConnection } from "@df/network";
import { createContract, createEthConnection } from "@df/network";
import diamondContractAbiUrl from "contracts/out/IWorld.sol/IWorld.abi.json";
import ArtifactNFTAbi from "contracts/out/ArtifactNFT.sol/ArtifactNFT.abi.json";
import type { Contract, providers, Wallet } from "ethers";

import { getNetworkConfig } from "../../mud/getNetworkConfig";
import { savedRpc } from "../../mud/rpcEndpoint";

/**
 * Loads the game contract, which is responsible for updating the state of the game.
 */
export async function loadDiamondContract<T extends Contract>(
  address: string,
  provider: providers.JsonRpcProvider,
  signer?: Wallet,
): Promise<T> {
  const abi = diamondContractAbiUrl; //;await fetch(diamondContractAbiUrl).then((r) => r.json());

  return createContract<T>(address, abi, provider, signer);
}

export async function loadArtifactNFTContract<T extends Contract>(
  address: string,
  provider: providers.JsonRpcProvider,
  signer?: Wallet,
): Promise<T> {
  return createContract<T>(address, ArtifactNFTAbi, provider, signer);
}

export async function getEthConnection(): Promise<EthConnection> {
  const network = getNetworkConfig();
  const url = network.provider.jsonRpcUrl;

  // 和游戏其他连接一样，优先用玩家在设置里填的节点，连不上再用默认节点。
  const custom = savedRpc(network.chainId);
  if (custom) {
    try {
      return await createEthConnection(custom);
    } catch (error) {
      console.warn("自定义 RPC 不可用，改用默认节点", error);
    }
  }
  return createEthConnection(url);
}
