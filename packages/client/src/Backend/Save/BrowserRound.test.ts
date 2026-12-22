import runtime from "../../../../contracts/script/multicall3.bytecode?raw";
import { expect, it, vi } from "vitest";
import { padHex, stringToHex, type Hex } from "viem";
import { bsc } from "viem/chains";
import { explore, isExplorableChunk, snapshot } from "./BrowserRound";
import { assets } from "../../Frontend/Components/LocalStake";
vi.mock("../Utils/SnarkArgsHelper", () => ({ default: {} }));
vi.mock("../BrowserWallet/tagai", () => ({
  roundWorld: "0x1111111111111111111111111111111111111111",
}));
vi.mock("../BrowserWallet/session", () => ({ chain: {} }));
const world = "0x1111111111111111111111111111111111111111";
const user = "0x2222222222222222222222222222222222222222";
const locker = "0x3333333333333333333333333333333333333333";
const nft = "0x4444444444444444444444444444444444444444";
const fixed = {
  multicallAddress: bsc.contracts.multicall3.address,
  allowFailure: false,
  blockNumber: 123n,
};
const code = runtime.trim() as Hex;
const calls = vi.fn();
const client = {
  getChainId: async () => 31337,
  getCode: async () => code,
  getBlockNumber: async () => 123n,
  multicall: calls,
} as unknown as Parameters<typeof snapshot>[1];
it("pins World and NFT stages to verified Multicall3 and ordered target/argument sets", async () => {
  const zero = (size: number) => padHex("0x00", { size });
  calls
    .mockResolvedValueOnce([
      [zero(34)],
      [zero(32)],
      [zero(32)],
      false,
      [zero(25)],
      [locker],
    ])
    .mockResolvedValueOnce([nft, user])
    .mockResolvedValueOnce([user, 1n])
    .mockResolvedValueOnce([0n]);
  expect((await snapshot(user, client, world)).spawn).toBe(0n);
  expect((await assets(locker, user, client)).id).toBe(0n);
  const row = (name: string, keys: Hex[] = []) => [
    world,
    "getRecord",
    [stringToHex("tbdf" + "\0".repeat(12) + name, { size: 32 }), keys],
  ];
  for (const [request] of calls.mock.calls)
    expect(request).toMatchObject(fixed);
  expect(
    calls.mock.calls.map(([request]) =>
      request.contracts.map(
        (item: { address: string; functionName: string; args: unknown }) => [
          item.address,
          item.functionName,
          item.args,
        ],
      ),
    ),
  ).toEqual([
    [
      row("SnarkConfig"),
      row("Player", [padHex(user)]),
      row("SpawnPlanet", [padHex(user)]),
      [world, "df__gameEnded", undefined],
      row("Ticker"),
      row("GamePassNFT"),
    ],
    [
      [locker, "nft", undefined],
      [locker, "handleRegistry", undefined],
    ],
    [
      [nft, "owner", undefined],
      [nft, "balanceOf", [user]],
    ],
    [[nft, "tokenOfOwnerByIndex", [user, 0n]]],
  ]);
});

it("excludes chunks that cross into the inner circle even when their centers are outside", () => {
  const square = (x: number, y: number) => ({
    bottomLeft: { x, y },
    sideLength: 32,
  });
  expect(isExplorableChunk(square(64, 0), 80, 160)).toBe(false);
  expect(isExplorableChunk(square(96, 0), 80, 160)).toBe(true);
  expect(isExplorableChunk(square(-128, -32), 80, 160)).toBe(true);
  expect(isExplorableChunk(square(128, 32), 80, 160)).toBe(false);
});

it("starts at the first unmined position in an existing spiral", () => {
  const postMessage = vi.fn();
  const terminate = vi.fn();
  vi.stubGlobal(
    "Worker",
    class {
      postMessage = postMessage;
      terminate = terminate;
    },
  );
  try {
    const game = {
      dir: { name: "test" },
      round: { map: {} },
      home: {},
    } as Parameters<typeof explore>[0];
    const stop = explore(
      game,
      { x: 320, y: 0 },
      1,
      "螺旋探索",
      vi.fn(),
      vi.fn(),
      {
        innerRadius: () => 160,
        outerRadius: 1000,
        hasChunk: ({ bottomLeft: { x, y } }) =>
          x === 320 && (y === 0 || y === 32),
      },
    );
    const { chunkFootprint } = JSON.parse(postMessage.mock.calls[0][0]);
    expect(chunkFootprint).toEqual({
      bottomLeft: { x: 352, y: 32 },
      sideLength: 32,
    });
    stop();
    expect(terminate).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllGlobals();
  }
});
