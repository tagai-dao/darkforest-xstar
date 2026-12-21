import assert from "node:assert/strict";
import { test } from "node:test";

import { concatHex, zeroHash, type PublicClient } from "viem";
import { bsc } from "viem/chains";

import type {
  Injection,
  RewardCursor,
  RewardScope,
} from "../src/rewardIndexDb";
import { RewardProjector } from "../src/rewardProjector";

const world = "0x0000000000000000000000000000000000001001";
const pool = "0x0000000000000000000000000000000000001002";
const token = "0x0000000000000000000000000000000000001003";
const community = "0x0000000000000000000000000000000000001004";
const start = 140000000n;

function fixture() {
  let head = start;
  let value: RewardCursor | undefined;
  let fail = false;
  let boundWorld = world;
  const reads: any[] = [];
  const batches: any[] = [];
  const event = {
    address: pool,
    removed: false,
    transactionHash: zeroHash,
    blockNumber: start + 1n,
    logIndex: 1,
    args: { amount: 27n },
  };
  const client = {
    chain: bsc,
    getBlock: async (args: unknown) => {
      assert.deepEqual(args, { blockTag: "finalized" });
      return { number: head };
    },
    multicall: async (opts: any) => {
      reads.push(opts);
      return opts.contracts.length === 1
        ? [
            [
              concatHex([
                pool,
                token,
                zeroHash.slice(0, 42) as `0x${string}`,
                community,
              ]),
              zeroHash,
              "0x",
            ],
          ]
        : [boundWorld, community, token];
    },
    getLogs: async (args: any) => {
      assert.equal(args.address, pool);
      assert.equal(args.event.name, "InjectedRewards");
      assert.equal(args.strict, true);
      batches.push(args);
      if (fail) throw new Error("RPC unavailable");
      return args.fromBlock === event.blockNumber ? [event, event] : [];
    },
  } as unknown as PublicClient;
  const db = {
    read: async () => value,
    initialize: async (
      scope: RewardScope,
      asset: typeof token,
      finalized: bigint,
    ) => {
      assert.deepEqual(scope, { chainId: 56, world, pool });
      value = {
        token: asset,
        startBlock: finalized + 1n,
        throughBlock: finalized,
        amount: 0n,
      };
    },
    apply: async (
      _scope: RewardScope,
      prior: RewardCursor,
      throughBlock: bigint,
      events: readonly Injection[],
    ) => {
      assert.equal(prior.throughBlock, value?.throughBlock);
      assert.ok(value);
      value = {
        ...value,
        throughBlock,
        amount: value.amount + events.reduce((sum, e) => sum + e.amount, 0n),
      };
      return true;
    },
  };
  return {
    projector: (first?: bigint) =>
      new RewardProjector(db, client, world, first),
    setHead: (next: bigint) => {
      head = next;
    },
    fail: () => {
      fail = true;
    },
    mismatch: () => {
      boundWorld = token;
    },
    read: () => value,
    reads,
    batches,
  };
}

test("starts after finalized head without a backfill, then resumes from its persisted cursor", async () => {
  const f = fixture();
  await f.projector().syncOnce();
  assert.deepEqual(f.batches, []);
  assert.equal(f.read()?.startBlock, start + 1n);
  assert.equal(f.read()?.throughBlock, start);
  assert.deepEqual(
    f.reads.map(({ contracts }) =>
      contracts.map(({ address, functionName }: any) => [
        address,
        functionName,
      ]),
    ),
    [
      [[world, "getRecord"]],
      [
        [pool, "world"],
        [pool, "getCommunity"],
        [community, "getCommunityToken"],
      ],
    ],
  );
  for (const read of f.reads) {
    assert.equal(read.multicallAddress, bsc.contracts.multicall3.address);
    assert.equal(read.blockNumber, start);
    assert.equal(read.allowFailure, false);
  }
  f.setHead(start + 510n);
  await f.projector().syncOnce();
  assert.deepEqual(
    f.batches.map(({ address, fromBlock, toBlock }) => [
      address,
      fromBlock,
      toBlock,
    ]),
    [
      [pool, start + 1n, start + 500n],
      [pool, start + 501n, start + 510n],
    ],
  );
  assert.equal(f.read()?.amount, 27n);
  await f.projector().syncOnce();
  assert.equal(f.batches.length, 2);
  assert.equal(f.read()?.throughBlock, start + 510n);
});

test("keeps the cursor on RPC failure and refuses mismatched pools", async () => {
  const f = fixture();
  f.mismatch();
  await assert.rejects(f.projector().syncOnce(), /do not match/);
  assert.equal(f.read(), undefined);
  assert.equal(f.batches.length, 0);

  const g = fixture();
  await g.projector().syncOnce();
  g.setHead(start + 2n);
  g.fail();
  await assert.rejects(g.projector().syncOnce(), /RPC unavailable/);
  assert.equal(g.read()?.throughBlock, start);
  assert.equal(g.read()?.amount, 0n);
});

test("indexes only DFX injections from the deployment block, once across restarts", async () => {
  const f = fixture();
  f.setHead(start + 5n);
  await f.projector(start + 1n).syncOnce();
  await f.projector(start + 1n).syncOnce();
  assert.equal(f.batches.length, 1);
  assert.equal(f.batches[0].fromBlock, start + 1n);
  assert.equal(f.read()?.amount, 27n);
});
