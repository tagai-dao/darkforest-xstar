/*
 * Creates components for use by the client.
 *
 * By default it returns the components from setupNetwork.ts, those which are
 * automatically inferred from the mud.config.ts table definitions.
 *
 * However, you can add or override components here as needed. This
 * lets you add user defined components, which may or may not have
 * an onchain component.
 */

import type { SetupNetworkResult } from "./setupNetwork";

export type ClientComponents = ReturnType<typeof createClientComponents>;
const maxVoyageInterpolationMs = 3000;

export function createClientComponents({
  components,
  latestBlock$,
  storedBlockLogs$,
  publicClient,
  world,
}: SetupNetworkResult) {
  let chainClockOffsetMs = 0;
  let latestBlock: { number: bigint; timestamp: bigint } | undefined;
  let syncedBlock: bigint | undefined;
  let confirmedTimestamp: number | undefined;
  let animationAnchorMs = 0;
  let animationObservedMs = 0;
  const local = publicClient.chain.id === 31337;
  const animationTime = (nowMs: number) =>
    confirmedTimestamp === undefined
      ? undefined
      : Math.min(
          confirmedTimestamp * 1000 + maxVoyageInterpolationMs,
          animationAnchorMs + Math.max(0, nowMs - animationObservedMs),
        );
  const confirmClock = () => {
    if (
      latestBlock &&
      syncedBlock !== undefined &&
      syncedBlock >= latestBlock.number
    ) {
      const timestamp = Number(latestBlock.timestamp);
      if (timestamp === confirmedTimestamp) return;
      const now = Date.now();
      animationAnchorMs = Math.min(
        timestamp * 1000 + maxVoyageInterpolationMs,
        Math.max(timestamp * 1000, animationTime(now) ?? 0),
      );
      animationObservedMs = now;
      confirmedTimestamp = timestamp;
    }
  };
  const heads = latestBlock$.subscribe((block) => {
    chainClockOffsetMs = Number(block.timestamp) * 1000 - Date.now();
    if (local && block.number !== null) {
      latestBlock = { number: block.number, timestamp: block.timestamp };
      confirmClock();
    }
  });
  const stored = local
    ? storedBlockLogs$.subscribe(({ blockNumber }) => {
        syncedBlock = blockNumber;
        confirmClock();
      })
    : undefined;
  world.registerDisposer(() => {
    heads.unsubscribe();
    stored?.unsubscribe();
  });

  return {
    ...components,
    getChainClockOffsetMs: () => chainClockOffsetMs,
    getGameClockOffsetMs: (nowMs: number, fallbackTimestamp: number) =>
      local
        ? (confirmedTimestamp ?? fallbackTimestamp) * 1000 - nowMs
        : chainClockOffsetMs,
    getVoyageAnimationClockOffsetMs: (
      nowMs: number,
      fallbackTimestamp: number,
    ) =>
      local
        ? (animationTime(nowMs) ?? fallbackTimestamp * 1000) - nowMs
        : chainClockOffsetMs,
  };
}
