import { pendingAction } from "./pending";
import runtime from "../../../../contracts/script/multicall3.bytecode?raw";
import { resourceToHex } from "@latticexyz/common";
import { locationIdFromDecStr } from "@df/serde";
import { beforeEach, expect, it, vi } from "vitest";
import {
  concatHex,
  decodeFunctionData,
  padHex,
  parseAbi,
  toHex,
  zeroHash,
  zeroAddress,
  type Hex,
  type PublicClient,
} from "viem";
import { bsc } from "viem/chains";
import {
  buySeasonNft,
  quoteSeasonNft,
  readSeasonNftAvailability,
  guildWithMainWallet,
  moveArtifactWithMainWallet,
  tradeArtifactWithMainWallet,
} from "./assetWalletActions";
import {
  buyJunkWithMainWallet,
  buySilverWithMainWallet,
  silverPurchaseAction,
} from "./mainWalletActions";

const wallet = vi.hoisted(() => ({
  world: "0x1111111111111111111111111111111111111111" as const,
  player: "0x2222222222222222222222222222222222222222" as const,
  send: vi.fn(),
  approveToken: vi.fn(),
  close: vi.fn(),
  open: vi.fn(),
}));
const rpc = vi.hoisted(() => ({
  chain: { id: 31337 },
  getBlock: vi.fn(),
  getCode: vi.fn(),
  multicall: vi.fn(),
}));
vi.mock("./tagai", () => ({
  identity: () => ({ address: wallet.player }),
  localGame: true,
  roundWorld: wallet.world,
}));
vi.mock("./spawnSigner", () => ({ openGameSigner: wallet.open }));
vi.mock("./session", () => ({ announce: vi.fn(), chain: rpc }));

const pool = "0x3333333333333333333333333333333333333333";
const token = "0x4444444444444444444444444444444444444444";
const system = "0x5555555555555555555555555555555555555555";
const planetId = locationIdFromDecStr("400");
const multicallAddress = bsc.contracts.multicall3.address;
const transactionAbi = parseAbi([
  "function df__buyJunk(uint256) payable",
  "function df__buySilver(uint256,uint8,uint256,uint256) payable",
  "function approve(address,uint256) returns(bool)",
  "function df__depositArtifact(uint256,uint256)",
  "function df__createGuild(string) payable",
  "function buy(uint256,uint256,uint256)",
  "function buyNextNFT() payable",
]);
const word = (value: bigint) => toHex(value, { size: 32 });
const record = (value: Hex) => [value, zeroHash, "0x"];
const table = (name: string, namespace = "df") =>
  resourceToHex({ type: "table", namespace, name });
const systemId = resourceToHex({
  type: "system",
  namespace: "df",
  name: "BuySilverSystem",
});
const config = concatHex([pool, token, pool, pool, system, "0x07d0"]);
const input = {
  deadline: 900,
  chainId: 31337,
  worldAddress: wallet.world,
  planetId,
  tier: 1,
  priceWhole: 24,
  priceWei: 24n,
  silverDisplay: 12,
  paymentToken: token,
  buySilverSystem: system,
  entryFeeWei: 3n,
};

beforeEach(() => {
  vi.resetAllMocks();
  rpc.getBlock.mockResolvedValue({ number: 100n, timestamp: 800n });
  rpc.getCode.mockResolvedValue(runtime.trim());
  wallet.send.mockResolvedValue(zeroHash);
  wallet.approveToken.mockResolvedValue(zeroHash);
  wallet.open.mockReturnValue({
    send: wallet.send,
    approveToken: wallet.approveToken,
    close: wallet.close,
  });
});

function expectBatch(
  index: number,
  blockNumber: bigint,
  contracts: Array<[string, string, unknown[]?]>,
) {
  const batch = rpc.multicall.mock.calls[index][0];
  expect(batch).toMatchObject({
    blockNumber,
    multicallAddress,
    allowFailure: false,
  });
  expect(
    batch.contracts.map(
      ({
        address,
        functionName,
        args,
      }: {
        address: string;
        functionName: string;
        args?: unknown[];
      }) => [address, functionName, args],
    ),
  ).toEqual(contracts.map(([address, fn, args]) => [address, fn, args]));
}

function expectSend(
  index: number,
  target: string,
  fn: string,
  args: unknown[] | undefined,
  value?: bigint,
) {
  const [address, calldata, payment] = wallet.send.mock.calls[index];
  expect(address).toBe(target);
  expect(payment).toBe(value);
  expect(decodeFunctionData({ abi: transactionAbi, data: calldata })).toEqual({
    functionName: fn,
    args,
  });
}

it("checks the current junk limit at the pinned block and purchases with the main wallet", async () => {
  const junk = concatHex([
    "0x01",
    ...[0n, 0n, 39n, 40n, 50n, 7n, 51n, 100n, 1n].map(word),
  ]);
  rpc.multicall.mockResolvedValue([record(word(10000n)), record(junk)]);
  await buyJunkWithMainWallet(wallet.world, wallet.player, 10, 40, 7n);
  expect(wallet.open).toHaveBeenCalledWith(wallet.player);
  expect(rpc.getCode).toHaveBeenCalledWith({
    address: multicallAddress,
    blockNumber: 100n,
  });
  expectBatch(0, 100n, [
    [
      wallet.world,
      "getRecord",
      [table("PlayerJunkLimit"), [padHex(wallet.player)]],
    ],
    [wallet.world, "getRecord", [table("JunkConfig"), []]],
  ]);
  expect(wallet.send).toHaveBeenCalledOnce();
  expectSend(0, wallet.world, "df__buyJunk", [40n], 7n);
});

it("checks the silver quote and token permission on one block per snapshot, then refreshes after approval", async () => {
  const worldReads: Array<[string, string, unknown[]]> = [
    [wallet.world, "getRecord", [table("DFXStarConfig"), []]],
    [wallet.world, "getRecord", [table("EntryFee"), []]],
    [wallet.world, "df__quoteBuySilver", [400n, 1]],
    [wallet.world, "getRecord", [table("Systems", "world"), [systemId]]],
  ];
  const tokenReads: Array<[string, string, unknown[]?]> = [
    [system, "trustedWorld"],
    [token, "allowance", [wallet.player, system]],
    [token, "balanceOf", [wallet.player]],
  ];
  const quote = [
    record(config),
    record(word(3n)),
    [22n, 12000n],
    record(concatHex([system, "0x01"])),
  ];
  rpc.getBlock
    .mockResolvedValueOnce({ number: 100n, timestamp: 800n })
    .mockResolvedValueOnce({ number: 101n, timestamp: 801n });
  rpc.multicall
    .mockResolvedValueOnce(quote)
    .mockResolvedValueOnce([wallet.world, 0n, 100n])
    .mockResolvedValueOnce(quote)
    .mockResolvedValueOnce([wallet.world, 1406300n, 100n]);
  await buySilverWithMainWallet(wallet.player, input);
  expect(wallet.open).toHaveBeenCalledOnce();
  expect(rpc.getCode.mock.calls.map(([args]) => args)).toEqual([
    { address: multicallAddress, blockNumber: 100n },
    { address: multicallAddress, blockNumber: 101n },
  ]);
  expect(rpc.multicall).toHaveBeenCalledTimes(4);
  expectBatch(0, 100n, worldReads);
  expectBatch(1, 100n, tokenReads);
  expectBatch(2, 101n, worldReads);
  expectBatch(3, 101n, tokenReads);
  expect(wallet.approveToken).toHaveBeenCalledExactlyOnceWith(
    token,
    system,
    24n,
    22n,
  );
  expect(wallet.send).toHaveBeenCalledOnce();
  expectSend(0, wallet.world, "df__buySilver", [400n, 1, 24n, 900n], 3n);
});

it("rejects an unexpected Multicall deployment before reading or sending", async () => {
  rpc.getCode.mockResolvedValue("0x01");
  await expect(buySilverWithMainWallet(wallet.player, input)).rejects.toThrow(
    "Multicall3",
  );
  expect(rpc.multicall).not.toHaveBeenCalled();
  expect(wallet.send).not.toHaveBeenCalled();
  expect(wallet.close).toHaveBeenCalledOnce();
});

it("approves only the artifact being deposited and verifies the registered portal again", async () => {
  const portalId = resourceToHex({
    type: "system",
    namespace: "df",
    name: "ArtifactPortalSy",
  });
  const worldReads: Array<[string, string, unknown[]]> = [
    [wallet.world, "getRecord", [table("ArtifactNFT"), []]],
    [wallet.world, "getRecord", [table("Systems", "world"), [portalId]]],
  ];
  const assetReads: Array<[string, string, unknown[]]> = [
    [token, "portalOf", [wallet.world]],
    [token, "holderOf", [18n]],
    [token, "getApproved", [18n]],
  ];
  const config = [record(token), record(concatHex([system, "0x01"]))];
  rpc.getBlock
    .mockResolvedValueOnce({ number: 100n })
    .mockResolvedValueOnce({ number: 101n });
  rpc.multicall
    .mockResolvedValueOnce(config)
    .mockResolvedValueOnce([system, wallet.player, zeroAddress])
    .mockResolvedValueOnce(config)
    .mockResolvedValueOnce([system, wallet.player, system]);

  await moveArtifactWithMainWallet("deposit", wallet.world, wallet.player, {
    planetHash: 400n,
    artifactId: 18n,
  });
  expectBatch(0, 100n, worldReads);
  expectBatch(1, 100n, assetReads);
  expectBatch(2, 101n, worldReads);
  expectBatch(3, 101n, assetReads);
  expect(wallet.send).toHaveBeenCalledTimes(2);
  expectSend(0, token, "approve", [system, 18n]);
  expectSend(1, wallet.world, "df__depositArtifact", [400n, 18n]);
});

it("checks the market registration, listing and existing allowance before buying", async () => {
  rpc.multicall
    .mockResolvedValueOnce([record(token)])
    .mockResolvedValueOnce([
      system,
      wallet.world,
      token,
      pool,
      2000,
      [token, 100n, 7n],
    ])
    .mockResolvedValueOnce([100n, 100n]);
  await tradeArtifactWithMainWallet({
    action: "buy",
    world: wallet.world,
    player: wallet.player,
    market: system,
    token: pool,
    nft: token,
    seller: token,
    id: 18n,
    price: 100n,
    nonce: 7n,
    burnBps: 2000,
  });
  expectBatch(0, 100n, [
    [wallet.world, "getRecord", [table("ArtifactNFT"), []]],
  ]);
  expectBatch(1, 100n, [
    [token, "market"],
    [token, "seasonWorld"],
    [system, "collection"],
    [system, "paymentToken"],
    [system, "burnBps"],
    [system, "listings", [18n]],
  ]);
  expectBatch(2, 100n, [
    [pool, "allowance", [wallet.player, system]],
    [pool, "balanceOf", [wallet.player]],
  ]);
  expect(wallet.send).toHaveBeenCalledOnce();
  expectSend(0, system, "buy", [18n, 100n, 7n]);
});

it("matches the creation fee to the pinned guild configuration", async () => {
  rpc.multicall.mockResolvedValue([
    record(concatHex([toHex(10n, { size: 16 }), toHex(0n, { size: 16 })])),
  ]);
  await guildWithMainWallet(
    "DARKFOREST_GUILD\n" +
      JSON.stringify({
        call: "df__createGuild",
        account: wallet.player,
        worldAddress: wallet.world,
        chainId: 31337,
        name: "Explorers",
        valueWei: "10",
      }),
  );
  expectBatch(0, 100n, [
    [wallet.world, "getRecord", [table("GuildConfig"), []]],
  ]);
  expect(wallet.send).toHaveBeenCalledOnce();
  expectSend(0, wallet.world, "df__createGuild", ["Explorers"], 10n);
});

it.each([
  { handle: "", held: 0n, stock: 0n, expected: "unavailable" },
  { handle: "", held: 0n, stock: 1n, expected: "available" },
  { handle: "player", held: 0n, expected: "available" },
  { handle: "", held: 1n, expected: "held" },
])(
  "reads NFT availability at the account snapshot block: %o",
  async ({ handle, held, stock, expected }) => {
    const registry = "0x6666666666666666666666666666666666666666";
    const client = {
      chain: bsc,
      multicall: rpc.multicall,
    } as unknown as PublicClient;
    const block = 50_000_000n;
    rpc.multicall
      .mockResolvedValueOnce([system, registry])
      .mockResolvedValueOnce([handle, 8n, pool, held]);
    if (stock !== undefined) rpc.multicall.mockResolvedValueOnce([stock]);
    await expect(
      readSeasonNftAvailability(client, block, wallet.player, token),
    ).resolves.toBe(expected);
    expectBatch(0, block, [
      [token, "nft"],
      [token, "handleRegistry"],
    ]);
    expectBatch(1, block, [
      [registry, "handleOf", [wallet.player]],
      [system, "remainingPaidMints"],
      [system, "ammVault"],
      [system, "balanceOf", [wallet.player]],
    ]);
    if (stock !== undefined) expectBatch(2, block, [[pool, "inventoryCount"]]);
    expect(rpc.multicall).toHaveBeenCalledTimes(stock === undefined ? 2 : 3);
  },
);

it.each([false, true])(
  "pins the NFT quote and rechecks inventory before paying (changed=%s)",
  async (changed) => {
    const registry = "0x6666666666666666666666666666666666666666";
    const nftReads: Array<[string, string, unknown[]?]> = [
      [registry, "handleOf", [wallet.player]],
      [system, "remainingPaidMints"],
      [system, "ammVault"],
      [system, "balanceOf", [wallet.player]],
    ];
    const vaultReads: Array<[string, string, unknown[]?]> = [
      [pool, "tokensPerNFT"],
      [pool, "quoteNormalNativeFee"],
      [pool, "inventoryCount"],
      [pool, "oldestTokenId"],
      [token, "balanceOf", [wallet.player]],
      [token, "allowance", [wallet.player, pool]],
    ];
    rpc.getBlock
      .mockResolvedValueOnce({ number: 100n })
      .mockResolvedValueOnce({ number: 101n });
    rpc.multicall
      .mockResolvedValueOnce(["", 8n, pool, 0n])
      .mockResolvedValueOnce([100n, 3n, 1n, 7n, 100n, 100n])
      .mockResolvedValueOnce(["", 8n, pool, 0n])
      .mockResolvedValueOnce([100n, 3n, 1n, changed ? 8n : 7n, 100n, 100n]);
    const quote = await quoteSeasonNft(wallet.player, system, registry, token);
    expect(wallet.send).not.toHaveBeenCalled();
    const result = buySeasonNft(
      {
        send: wallet.send,
        close: wallet.close,
        sign: vi.fn(),
        approveToken: wallet.approveToken,
      },
      wallet.player,
      system,
      registry,
      token,
      quote,
    );
    if (changed) await expect(result).rejects.toThrow("NFT 报价或库存已变化");
    else await expect(result).resolves.toBeUndefined();
    expectBatch(0, 100n, nftReads);
    expectBatch(1, 100n, vaultReads);
    expectBatch(2, 101n, nftReads);
    expectBatch(3, 101n, vaultReads);
    expect(wallet.send).toHaveBeenCalledTimes(changed ? 0 : 1);
    if (!changed) expectSend(0, pool, "buyNextNFT", undefined, 3n);
  },
);

it("keeps only the selected silver purchase pending while the wallet awaits approval and unlocks on rejection", async () => {
  const quote = [
    record(config),
    record(word(3n)),
    [22n, 12000n],
    record(concatHex([system, "0x01"])),
  ];
  rpc.multicall
    .mockResolvedValueOnce(quote)
    .mockResolvedValueOnce([wallet.world, 0n, 100n]);
  let rejectSignature!: (error: Error) => void;
  wallet.approveToken.mockImplementationOnce(
    () =>
      new Promise((_, reject) => {
        rejectSignature = reject;
      }),
  );

  const purchase = buySilverWithMainWallet(wallet.player, input);
  const rejected = expect(purchase).rejects.toThrow(
    "User rejected the request",
  );
  const key = silverPurchaseAction(input.planetId, input.tier);
  expect(pendingAction()).toBe(key);
  await vi.waitFor(() => expect(wallet.approveToken).toHaveBeenCalledOnce());
  expect(pendingAction()).toBe(key);
  await expect(
    buySilverWithMainWallet(wallet.player, { ...input, tier: 2 }),
  ).rejects.toThrow("上一笔");
  rejectSignature(new Error("User rejected the request"));
  await rejected;
  expect(wallet.send).not.toHaveBeenCalled();
  expect(wallet.close).toHaveBeenCalledOnce();
  expect(pendingAction()).toBeUndefined();

  rpc.multicall
    .mockResolvedValueOnce(quote)
    .mockResolvedValueOnce([wallet.world, 24n, 100n]);
  await expect(buySilverWithMainWallet(wallet.player, input)).resolves.toBe(
    zeroHash,
  );
  expectSend(0, wallet.world, "df__buySilver", [400n, 1, 24n, 900n], 3n);
  expect(pendingAction()).toBeUndefined();
});

it("does not send a purchase if the refreshed on-chain allowance is insufficient", async () => {
  const quote = [
    record(config),
    record(word(3n)),
    [22n, 12000n],
    record(concatHex([system, "0x01"])),
  ];
  rpc.getBlock
    .mockResolvedValueOnce({ number: 100n, timestamp: 800n })
    .mockResolvedValueOnce({ number: 101n, timestamp: 801n });
  rpc.multicall
    .mockResolvedValueOnce(quote)
    .mockResolvedValueOnce([wallet.world, 0n, 100n])
    .mockResolvedValueOnce(quote)
    .mockResolvedValueOnce([wallet.world, 21n, 100n]);
  await expect(buySilverWithMainWallet(wallet.player, input)).rejects.toThrow(
    "购银授权额度不足",
  );
  expect(wallet.approveToken).toHaveBeenCalledOnce();
  expect(wallet.send).not.toHaveBeenCalled();
  expect(rpc.multicall.mock.calls.map(([args]) => args.blockNumber)).toEqual([
    100n,
    100n,
    101n,
    101n,
  ]);
});
