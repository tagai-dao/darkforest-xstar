import assert from "node:assert/strict";
import { test } from "node:test";

import type { ClaimCursor } from "../src/communityClaimsDb";
import {
  claimsDeployment,
  CommunityClaimsProjector,
} from "../src/communityClaimsProjector";

const world = "0x0000000000000000000000000000000000000001";
const pool = "0x0000000000000000000000000000000000000002";
const community = "0x0000000000000000000000000000000000000003";
const token = "0x0000000000000000000000000000000000000004";
const factory = "0x0000000000000000000000000000000000000005";
const scope = { chainId: 56, world, pool, community, token, factory } as const;
const creation = 142321510n;

test("uses the fixed finalized Graph snapshot, excludes game claims by event ID, and resumes by operation index", async () => {
  let saved: ClaimCursor | undefined;
  let indexed = Number(creation) - 1;
  let failExclusion = false;
  let pages = 0;
  const seen: string[] = [];
  const db: ConstructorParameters<typeof CommunityClaimsProjector>[0] = {
    read: async () => saved,
    applyPage: async (
      key,
      deployment,
      previous,
      block,
      index,
      claims,
      complete,
    ) => {
      assert.deepEqual(key, scope);
      assert.equal(deployment, claimsDeployment);
      assert.equal(previous.index, saved?.index ?? -1n);
      assert.equal(block, indexed - 1);
      const sum = claims.reduce((a, x) => a + x.amount, previous.scannedAmount);
      seen.push(...claims.map((c) => c.id));
      saved = {
        index,
        scannedAmount: sum,
        amount: complete ? sum : previous.amount,
        throughBlock: complete ? block : previous.throughBlock,
        scanBlock: complete ? null : block,
      };
      return true;
    },
  };
  const query: ConstructorParameters<
    typeof CommunityClaimsProjector
  >[1] = async <T>(doc: string, args?: Record<string, unknown>) => {
    const block = Number(args?.block ?? indexed);
    const _meta = {
      deployment: claimsDeployment,
      hasIndexingErrors: false,
      block: { number: block, hash: null },
    };
    if (!args) return { _meta } as T;
    assert.equal(block, indexed - 1);
    if (doc.includes("ClaimsPool"))
      return {
        _meta,
        pool: {
          id: pool,
          dfxWorld: world,
          community: { id: community },
          poolFactory: factory,
        },
      } as T;
    if (doc.includes("ClaimsPage")) {
      pages++;
      assert.equal(args.pool, pool);
      assert.equal(args.community, community);
      assert.match(doc, /type: HARVEST, index_gt: \$after/);
      const all = [
        { id: "0x01", index: "50", amount: "15", asset: token },
        { id: "0x02", index: "51", amount: "35", asset: token },
      ];
      return {
        _meta,
        userOperationHistories: all.filter(
          (row) => BigInt(row.index) > BigInt(args.after as string),
        ),
      } as T;
    }
    assert.deepEqual(args.ids, ["0x01", "0x02"]);
    return {
      _meta: failExclusion
        ? { ..._meta, block: { number: block - 1, hash: null } }
        : _meta,
      dfxStarRewardEvents: [{ id: "0x02" }],
    } as T;
  };
  const projector = new CommunityClaimsProjector(db, query);
  const sync = (finalized: bigint) =>
    projector.sync(scope, creation, finalized);
  await sync(creation);
  assert.equal(pages, 0);
  assert.equal(saved, undefined);
  indexed = Number(creation) + 10;
  failExclusion = true;
  await assert.rejects(sync(creation + 9n), /snapshot/);
  assert.deepEqual(seen, []);
  failExclusion = false;
  await sync(creation + 9n);
  assert.equal(saved?.amount, 15n);
  assert.deepEqual(seen, ["0x01"]);
  await sync(creation + 9n);
  assert.equal(pages, 2);
  indexed++;
  await sync(creation + 10n);
  assert.equal(pages, 3);
  assert.equal(saved?.amount, 15n);
  assert.deepEqual(seen, ["0x01"]);
});
