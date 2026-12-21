import { CONTRACT_PRECISION } from "@df/constants";
import { locationIdFromHexStr } from "@df/serde";
import { getComponentValue, type Entity } from "@latticexyz/recs";
import { encodeEntity, decodeEntity } from "@latticexyz/store-sync/recs";
import { useMUD } from "@mud/MUDContext";
import { useEffect, useState } from "react";
import type { Address, Hex } from "viem";
import { useUIManager } from "../Utils/AppHooks";
import { pendingKills } from "./pendingKills";

export function useLiveKills(account?: Address) {
  const ui = useUIManager();
  const {
    components: { Move, PendingMove, PlayerKillStats },
  } = useMUD();
  const [value, setValue] = useState<{
    account: Address;
    total: bigint;
    pending: bigint;
  }>();
  useEffect(() => {
    if (!account) return;
    const playerKey = encodeEntity(PlayerKillStats.metadata.keySchema, {
      player: account,
    });
    const targets = new Set<Hex>();
    // Index the account's candidate destinations once, then follow local RECS updates.
    const track = (entity: Entity) => {
      if (getComponentValue(Move, entity)?.captain.toLowerCase() === account)
        targets.add(decodeEntity(Move.metadata.keySchema, entity).to);
    };
    for (const entity of Move.entities()) track(entity);
    const sub = Move.update$.subscribe(({ entity }) => track(entity));
    const refresh = () => {
      try {
        const settled =
          getComponentValue(PlayerKillStats, playerKey)?.populationDestroyed ??
          0n;
        const now = ui.getCurrentTick();
        let pending = 0n;
        for (const to of targets) {
          const queue = getComponentValue(
            PendingMove,
            encodeEntity(PendingMove.metadata.keySchema, { to }),
          );
          if (!queue?.number) continue;
          const flights = [];
          for (let i = 0; i < queue.number; i++) {
            const shift = BigInt(8 * (29 - ((queue.head + i) % 30)));
            const index = Number((queue.indexes >> shift) & 255n);
            const move = getComponentValue(
              Move,
              encodeEntity(Move.metadata.keySchema, { to, index }),
            );
            if (!move) throw Error("Missing active move");
            flights.push(move);
          }
          if (
            !flights.some(
              (m) =>
                m.captain.toLowerCase() === account &&
                Number(m.arrivalTick) <= now,
            )
          )
            continue;
          const planet = ui
            .getGameManager()
            .getContractAPI()
            .getPlanetById(locationIdFromHexStr(to));
          if (!planet) throw Error("Missing destination");
          pending += pendingKills(account, planet, flights, now, (a, b, tick) =>
            ui.inSameGuildAtTick(a, b, tick),
          );
        }
        const total = (settled + pending) / BigInt(CONTRACT_PRECISION);
        setValue((old) =>
          old?.account === account &&
          old.total === total &&
          old.pending === pending
            ? old
            : { account, total, pending },
        );
      } catch {
        // A snapshot can still be loading. Retry with both values together.
        setValue(undefined);
      }
    };
    refresh();
    const timer = setInterval(refresh, 1000);
    return () => {
      clearInterval(timer);
      sub.unsubscribe();
    };
  }, [account, ui, Move, PendingMove, PlayerKillStats]);
  return value?.account === account ? value : undefined;
}
