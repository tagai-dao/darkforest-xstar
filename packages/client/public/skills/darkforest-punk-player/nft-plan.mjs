import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  bindRound,
  MULTICALL3,
  MULTICALL3_CODE_HASH,
  WORLD,
} from "./check-buy-silver.mjs";
import { loadRound } from "./round.mjs";

const [directory, wallet, from, action = "buy", tokenId, recipient] =
  process.argv.slice(2);
if (
  !directory ||
  !["ordinary", "binance"].includes(wallet) ||
  !["buy", "stake", "withdraw", "status"].includes(action)
) {
  throw new Error(
    "Usage: node nft-plan.mjs TAGCLAW_DIR ordinary|binance PLAYER buy|stake|withdraw|status [tokenId] [beneficiary]",
  );
}
const base = pathToFileURL(resolve(directory, "scripts/tagclaw.mjs"));
const { ethers } = createRequire(base)("ethers");
const { Snapshot, call } = await import(new URL("./lib/snapshot.mjs", base));
const { prepareBrokerNft } = await import(
  new URL("./lib/broker-nft.mjs", base)
);
const round = await loadRound();
bindRound(round);
const provider = new ethers.JsonRpcProvider(round.rpc, undefined, {
  batchMaxCount: 1,
});
const player = ethers.getAddress(from);
const same = (a, b) => ethers.getAddress(a) === ethers.getAddress(b);
const lockerAbi = [
  "function nft() view returns(address)",
  "function world() view returns(address)",
  "function isPlayerInActiveSeason(address) view returns(bool)",
  "function stakedTokenOf(address) view returns(uint256)",
  "function stake(uint256,address)",
  "function stakerOf(uint256) view returns(address)",
  "function withdraw(uint256)",
];
const nftAbi = [
  "function balanceOf(address) view returns(uint256)",
  "function ownerOf(uint256) view returns(address)",
  "function getApproved(uint256) view returns(address)",
  "function approve(address,uint256)",
  "function communityToken() view returns(address)",
  "function community() view returns(address)",
];
const worldAbi = [
  "function getRecord(bytes32,bytes32[]) view returns(bytes,bytes32,bytes)",
  "function df__gameEnded() view returns(bool)",
];
const record = (name) =>
  call(WORLD, worldAbi, "getRecord", [
    ethers.hexlify(
      ethers.concat([
        "0x7462",
        ethers.encodeBytes32String("df").slice(0, 30),
        ethers.encodeBytes32String(name).slice(0, 34),
      ]),
    ),
    [],
  ]);

async function plan(snapshot) {
  if (
    !same(snapshot.metadata().multicall, MULTICALL3) ||
    ethers.keccak256(
      await provider.getCode(MULTICALL3, snapshot.block.number),
    ) !== MULTICALL3_CODE_HASH
  )
    throw new Error("Unverified Multicall3");
  const [[pass], [config], ended] = await snapshot.read([
    record("GamePassNFT"),
    record("DFXStarConfig"),
    call(WORLD, worldAbi, "df__gameEnded"),
  ]);
  const locker = ethers.getAddress(pass);
  const token = ethers.dataSlice(config, 20, 40);
  const community = ethers.dataSlice(config, 60, 80);
  const [pool, sponsored, id, bound] = await snapshot.read([
    call(locker, lockerAbi, "nft"),
    call(locker, lockerAbi, "isPlayerInActiveSeason", [player]),
    call(locker, lockerAbi, "stakedTokenOf", [player]),
    call(locker, lockerAbi, "world"),
  ]);
  if (!same(bound, WORLD)) throw new Error("Locker World mismatch");
  const [balance, currency, ownerCommunity, depositor] = await snapshot.read([
    call(pool, nftAbi, "balanceOf", [player]),
    call(pool, nftAbi, "communityToken"),
    call(pool, nftAbi, "community"),
    call(locker, lockerAbi, "stakerOf", [id]),
  ]);
  const staked = same(depositor, player);
  if (!same(token, currency) || !same(community, ownerCommunity))
    throw new Error("Game NFT mismatch");
  const status = {
    ...snapshot.metadata(),
    world: WORLD,
    locker,
    pool,
    player,
    staked,
    sponsored,
    stakedId: staked ? id : null,
    ended,
    balance,
  };
  if (action === "status") return status;
  if (action === "buy") {
    if (ended) throw new Error("Round ended, select the next World");
    if (staked || balance > 0n) return { ...status, message: "已有 NFT" };
    if (wallet === "binance") {
      try {
        return await prepareBrokerNft(snapshot, {
          pool,
          from: player,
          action: "mint",
        });
      } catch (error) {
        if (
          !["BINANCE_HANDLE_REQUIRED", "NFT_MINT_UNAVAILABLE"].includes(
            error.message,
          )
        )
          throw error;
      }
    }
    try {
      return await prepareBrokerNft(snapshot, {
        pool,
        from: player,
        action: "buy-next",
      });
    } catch (error) {
      if (error.message !== "NFT_INVENTORY_EMPTY") throw error;
      return {
        ...status,
        message:
          "Nutbox AMM 暂无库存，目前只有符合条件的 Binance Agent Wallet 可以 mint。",
      };
    }
  }
  function transaction(to, abi, method, args) {
    return {
      ...status,
      method,
      transaction: {
        chainId: 56,
        from: player,
        to,
        value: "0",
        data: new ethers.Interface(abi).encodeFunctionData(method, args),
      },
    };
  }
  if (action === "withdraw") {
    if (!staked) throw new Error("Withdrawal unavailable");
    return transaction(locker, lockerAbi, "withdraw", [id]);
  }
  if (ended || staked || !tokenId)
    throw new Error("Check round, stake and token ID");
  const beneficiary = ethers.getAddress(recipient ?? player);
  if (beneficiary === ethers.ZeroAddress)
    throw new Error("Invalid staking address");
  status.beneficiary = beneficiary;
  const [owner, approved, active] = await snapshot.read([
    call(pool, nftAbi, "ownerOf", [tokenId]),
    call(pool, nftAbi, "getApproved", [tokenId]),
    call(locker, lockerAbi, "isPlayerInActiveSeason", [beneficiary]),
  ]);
  if (active) throw new Error("Beneficiary already sponsored");
  if (!same(owner, player)) throw new Error("NFT owner mismatch");
  return same(approved, locker)
    ? transaction(locker, lockerAbi, "stake", [tokenId, beneficiary])
    : transaction(pool, nftAbi, "approve", [locker, tokenId]);
}

try {
  const snapshot = await Snapshot.open(provider);
  const result = await plan(snapshot);
  const pinned = await provider.getBlock(snapshot.block.number);
  if (pinned?.hash !== snapshot.block.hash) throw new Error("Snapshot changed");
  console.log(
    JSON.stringify(result, (_, v) => (typeof v === "bigint" ? String(v) : v)),
  );
} finally {
  provider.destroy();
}
