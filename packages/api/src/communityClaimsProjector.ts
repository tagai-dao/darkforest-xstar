import type { Address } from "viem";

import type {
  ClaimCursor,
  ClaimRow,
  CommunityClaimsDb,
} from "./communityClaimsDb";
import type { RewardScope } from "./rewardIndexDb";

export const claimsDeployment =
  "QmTa7b7PjPDtUsxbrFJqJgVC58TtURYH6V2gTBkvRbgzXK";
const gateway = `https://gateway.thegraph.com/api/deployments/id/${claimsDeployment}`;
const pageSize = 250;
const initialCursor: ClaimCursor = {
  index: -1n,
  scannedAmount: 0n,
  amount: 0n,
  throughBlock: null,
  scanBlock: null,
};
const metaFields = "deployment hasIndexingErrors block { number hash }";
type Meta = {
  deployment: string;
  hasIndexingErrors: boolean;
  block: { number: number; hash: string | null };
};
type PoolRow = {
  id: string;
  dfxWorld: string;
  community: { id: string };
  poolFactory: string;
};
type Operation = {
  id: string;
  index: string;
  amount: string | null;
  asset: string;
};
type Scope = RewardScope & {
  community: Address;
  token: Address;
  factory: Address;
};
type Query = <T>(
  query: string,
  variables?: Record<string, unknown>,
) => Promise<T>;

export function graphClaimQuery(apiKey: string): Query {
  return async <T>(query: string, variables: Record<string, unknown> = {}) => {
    const response = await fetch(gateway, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query, variables }),
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`Graph claims HTTP ${response.status}`);
    const result = (await response.json()) as {
      data?: unknown;
      errors?: unknown[];
    };
    if (result.errors?.length || !result.data)
      throw new Error("Graph claims query returned incomplete data");
    return result.data as T;
  };
}

function verified(meta: Meta, block?: number) {
  if (
    meta.deployment !== claimsDeployment ||
    meta.hasIndexingErrors !== false ||
    !Number.isSafeInteger(meta.block.number) ||
    (block !== undefined &&
      (meta.block.number !== block ||
        (meta.block.hash !== null &&
          !/^0x[0-9a-f]{64}$/i.test(meta.block.hash))))
  )
    throw new Error("Graph claims snapshot is invalid");
  return meta.block;
}

const same = (actual: string, expected: string) =>
  actual?.toLowerCase() === expected.toLowerCase();
const uint = (value: unknown): value is string =>
  typeof value === "string" && /^\d{1,78}$/.test(value);

export class CommunityClaimsProjector {
  constructor(
    private readonly db: Pick<CommunityClaimsDb, "read" | "applyPage">,
    private readonly query: Query,
  ) {}

  async sync(scope: Scope, creationBlock: bigint, finalized: bigint) {
    const { _meta } = await this.query<{ _meta: Meta }>(
      `{ _meta { ${metaFields} } }`,
    );
    const available = Math.min(verified(_meta).number, Number(finalized));
    if (BigInt(available) < creationBlock) return;
    let state = (await this.db.read(scope, claimsDeployment)) ?? initialCursor;
    const block = state.scanBlock ?? available;
    if (
      block > available ||
      (state.throughBlock !== null && state.throughBlock >= block)
    )
      return;

    const pool = scope.pool.toLowerCase();
    const community = scope.community.toLowerCase();
    const base = await this.query<{ _meta: Meta; pool: PoolRow | null }>(
      `
      query ClaimsPool($id: Bytes!, $block: Int!) {
        _meta(block: {number: $block}) { ${metaFields} }
        pool(id: $id, block: {number: $block}) { id dfxWorld community { id } poolFactory }
      }`,
      { id: pool, block },
    );
    const hash = verified(base._meta, block).hash;
    if (
      !base.pool ||
      !same(base.pool.id, pool) ||
      !same(base.pool.dfxWorld, scope.world) ||
      !same(base.pool.community.id, community) ||
      !same(base.pool.poolFactory, scope.factory)
    )
      throw new Error("Graph claims pool does not match the current World");

    for (;;) {
      const page = await this.query<{
        _meta: Meta;
        userOperationHistories: Operation[];
      }>(
        `
        query ClaimsPage($pool: String!, $community: String!, $after: BigInt!, $block: Int!) {
          _meta(block: {number: $block}) { ${metaFields} }
          userOperationHistories(block: {number: $block}, first: ${pageSize}, orderBy: index,
            orderDirection: asc, where: {pool: $pool, community: $community, type: HARVEST, index_gt: $after}) {
            id index amount asset
          }
        }`,
        { pool, community, after: String(state.index), block },
      );
      if (verified(page._meta, block).hash !== hash)
        throw new Error("Graph claim snapshot changed");
      const ids = page.userOperationHistories.map((row) => row.id);
      if (ids.length > pageSize || new Set(ids).size !== ids.length)
        throw new Error("Invalid Graph claim page");
      let gameClaims = new Set<string>();
      if (ids.length) {
        // Both mappings use the same transaction hash and log-index ID. Exclude
        // the pool's own Claim events before counting the Community's withdrawals.
        const result = await this.query<{
          _meta: Meta;
          dfxStarRewardEvents: { id: string }[];
        }>(
          `
          query ExcludeGameClaims($ids: [Bytes!]!, $block: Int!) {
            _meta(block: {number: $block}) { ${metaFields} }
            dfxStarRewardEvents(block: {number: $block}, first: ${pageSize},
              where: {id_in: $ids, eventType: EXTERNAL_REWARDS_CLAIMED}) { id }
          }`,
          { ids, block },
        );
        if (verified(result._meta, block).hash !== hash)
          throw new Error("Graph game claim snapshot changed");
        const candidates = new Set(ids);
        gameClaims = new Set(result.dfxStarRewardEvents.map((row) => row.id));
        if ([...gameClaims].some((id) => !candidates.has(id)))
          throw new Error("Unexpected game reward claim");
      }
      let lastIndex = state.index;
      const claims: ClaimRow[] = [];
      for (const row of page.userOperationHistories) {
        if (
          !/^0x(?:[0-9a-f]{2}){1,95}$/.test(row.id) ||
          !uint(row.index) ||
          !uint(row.amount) ||
          !same(row.asset, scope.token) ||
          BigInt(row.index) <= lastIndex
        )
          throw new Error("Invalid Graph reward claim");
        lastIndex = BigInt(row.index);
        if (!gameClaims.has(row.id))
          claims.push({
            id: row.id,
            index: lastIndex,
            amount: BigInt(row.amount),
          });
      }
      const complete = ids.length < pageSize;
      if (
        !(await this.db.applyPage(
          scope,
          claimsDeployment,
          state,
          block,
          lastIndex,
          claims,
          complete,
        )) ||
        complete
      )
        return;
      state = { ...state, index: lastIndex, scanBlock: block };
    }
  }
}
