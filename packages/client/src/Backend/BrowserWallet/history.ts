import { openDB } from "idb";
import type { Hex } from "viem";
import type { ActionRecord } from "../Save/FileChunkSource";
import type { Order } from "./orders";
import { chain, type Scope } from "./session";

const names: Record<string, string> = {
  move: "move",
  moveBls: "move",
  addJunkBls: "add-junk",
  findArtifactBls: "find-artifact",
  revertMove: "revert-move",
  upgradePlanet: "upgrade",
  addJunk: "add-junk",
  clearJunk: "clear-junk",
  withdrawSilver: "withdraw-silver",
  withdrawMaterial: "withdraw-material",
  withdrawResources: "withdraw-resources",
  prospectPlanet: "prospect",
  findingArtifact: "find-artifact",
  chargeArtifact: "charge-artifact",
  activateArtifact: "activate-artifact",
  shutdownArtifact: "shutdown-artifact",
  destroy: "land-bomb",
  destroyBls: "land-bomb",
  revoke: "revoke",
};

export type BrowserAction = ActionRecord & {
  tx: Hex;
  time: string;
  status: "pending" | "success" | "reverted";
  amount?: string;
  material?: number;
  branch?: "防御" | "射程" | "速度";
  item?: string;
};

// Store only display data. Do not persist the signing session, circuit inputs or proofs.
export function browserAction(
  name: string,
  tx: Hex,
  o?: Partial<Order>,
): BrowserAction {
  const record: BrowserAction = {
    tx,
    time: new Date().toISOString(),
    status: "pending",
    action: names[name] ?? name,
  };
  if (!o) return record;
  record.from = o.fromHash ?? o.planetHash;
  record.to = o.toHash ?? o.toPlanetHash;
  if (name === "withdrawResources") record.amount = o.points;
  if (record.action === "move") {
    record.amount = o.population;
    if (o.artifactId && o.artifactId !== "0") record.item = o.artifactId;
  }
  if (name === "upgradePlanet")
    record.branch = o.rangeTimes ? "射程" : o.speedTimes ? "速度" : "防御";
  if (name === "withdrawMaterial" || name === "withdrawSilver") {
    record.amount = o.amount;
    record.material = name === "withdrawMaterial" ? o.materialType : 0;
  }
  if (name === "revertMove") record.item = o.moveId;
  if (record.action === "land-bomb") {
    record.item = o.artifactId;
    record.to = o.targetHash;
  }
  if (["chargeArtifact", "activateArtifact", "shutdownArtifact"].includes(name))
    record.item = o.artifactId;
  return record;
}

export function mergeActions(
  agent: ActionRecord[],
  browser: BrowserAction[],
): (ActionRecord | BrowserAction)[] {
  if (!browser.length) return agent;
  const local = new Map(browser.map((row) => [row.tx.toLowerCase(), row]));
  const list = [
    ...agent.filter((row) => !row.tx || !local.has(row.tx.toLowerCase())),
    ...local.values(),
  ];
  return list.sort(
    (a, b) => (Date.parse(a.time ?? "") || 0) - (Date.parse(b.time ?? "") || 0),
  );
}

export const historyKey = ({ world, player }: Scope) =>
  (chain.chain.id + ":" + world + ":" + player).toLowerCase();
type Listener = (entry: BrowserAction) => void;
const listeners = new Map<string, Set<Listener>>();
const database = () =>
  openDB("df-browser-actions", 1, {
    upgrade(db) {
      db.createObjectStore("actions");
    },
  });
const inflight = new Set<string>();
function publish(key: string, row: BrowserAction) {
  for (const fn of listeners.get(key) ?? []) fn(row);
  if (typeof indexedDB === "undefined") return;
  void database()
    .then(async (db) => {
      try {
        await db.put("actions", row, [key, row.tx]);
      } finally {
        db.close();
      }
    })
    .catch(() => console.warn("Could not save browser action", row.tx));
}

// A receipt timeout is not proof of failure. Leave it pending for reconciliation.
export async function waitForAction(scope: Scope, row: BrowserAction) {
  const key = historyKey(scope);
  inflight.add(row.tx);
  publish(key, row);
  try {
    const receipt = await chain.waitForTransactionReceipt({ hash: row.tx });
    publish(key, { ...row, status: receipt.status });
    return receipt;
  } finally {
    inflight.delete(row.tx);
  }
}

export function watchActions(
  key: string,
  receive: (rows: BrowserAction[]) => void,
) {
  const rows = new Map<string, BrowserAction>();
  let stopped = false;
  const update = (row: BrowserAction) => {
    rows.set(row.tx, row);
    receive(Array.from(rows.values()));
  };
  const group = listeners.get(key) ?? new Set<Listener>();
  listeners.set(key, group);
  group.add(update);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const reconcile = async () => {
    if (stopped) return;
    for (const row of rows.values()) {
      if (stopped) return;
      if (row.status !== "pending" || inflight.has(row.tx)) continue;
      try {
        const receipt = await chain.getTransactionReceipt({ hash: row.tx });
        if (!stopped && rows.get(row.tx) === row)
          publish(key, { ...row, status: receipt.status });
      } catch {
        /* May still be pending, or RPC temporarily unavailable. */
      }
    }
    if (!stopped) timer = setTimeout(() => void reconcile(), 30000);
  };
  void database()
    .then(async (db) => {
      try {
        const load = (scope: string): Promise<BrowserAction[]> =>
          db.getAll("actions", IDBKeyRange.bound([scope], [scope, []]));
        const saved = await load(key);
        // A local trial build wrote fork actions under the BSC prefix.
        // Only recover those entries on the dedicated local trial origins.
        if (
          import.meta.env.VITE_BSC_FORK === "true" &&
          key.startsWith("31337:") &&
          ["http://127.0.0.1:18549", "http://127.0.0.1:18555"].includes(location.origin)
        ) {
          saved.push(...(await load(key.replace(/^31337:/, "56:"))));
        }
        if (stopped) return;
        for (const row of saved) if (!rows.has(row.tx)) rows.set(row.tx, row);
        receive(Array.from(rows.values()));
      } finally {
        db.close();
      }
    })
    .catch(() => console.warn("Could not load browser actions"))
    .finally(() => void reconcile());
  return () => {
    stopped = true;
    clearTimeout(timer);
    group.delete(update);
    if (!group.size) listeners.delete(key);
  };
}
