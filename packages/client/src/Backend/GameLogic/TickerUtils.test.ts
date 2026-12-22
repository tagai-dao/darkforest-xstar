import {
  createClientComponents,
  type ClientComponents,
} from "@mud/createClientComponents";
import { Subject } from "rxjs";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TickerUtils } from "./TickerUtils";

vi.mock("@latticexyz/recs", () => ({
  getComponentValue: (component: unknown) => component,
}));
vi.mock("@latticexyz/store-sync/recs", () => ({
  singletonEntity: "singleton",
}));

afterEach(() => vi.restoreAllMocks());

describe("TickerUtils", () => {
  it("reaches the arrival tick when chain time is ahead of the browser", () => {
    vi.spyOn(Date, "now").mockReturnValue(100_000);
    const ticker = {
      tickRate: 20,
      tickNumber: 500,
      timestamp: 7290,
      paused: false,
    };
    const clock = new TickerUtils({
      components: {
        Ticker: ticker,
        getGameClockOffsetMs: () => 7_200_000,
      } as unknown as ClientComponents,
    });

    expect(clock.getCurrentTick()).toBe(700);
    expect(clock.convertTickToMs(700)).toBe(100_000);
    expect(clock.convertMsToTick(100_000)).toBe(700);

    ticker.paused = true;
    expect(clock.getCurrentTick()).toBe(500);
  });

  it("waits until the local block and its game logs are synchronized before advancing arrivals", () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(100_000);
    const ticker = {
      tickRate: 10,
      tickNumber: 500,
      timestamp: 7200,
      paused: false,
    };
    const heads = new Subject<{ number: bigint; timestamp: bigint }>();
    const stored = new Subject<{ blockNumber: bigint; logs: [] }>();
    const dispose = vi.fn();
    const components = createClientComponents({
      components: { Ticker: ticker },
      publicClient: { chain: { id: 31337 } },
      latestBlock$: heads,
      storedBlockLogs$: stored,
      world: { registerDisposer: dispose },
    } as unknown as Parameters<typeof createClientComponents>[0]);
    const clock = new TickerUtils({ components });
    expect(clock.getCurrentTick()).toBe(500);
    heads.next({ number: 8n, timestamp: 7203n });
    now.mockReturnValue(150_000);
    stored.next({ blockNumber: 7n, logs: [] });
    expect(clock.getCurrentTick()).toBe(500);
    stored.next({ blockNumber: 8n, logs: [] });
    expect(clock.getCurrentTick()).toBe(530);
    now.mockReturnValue(200_000);
    expect(clock.getCurrentTick()).toBe(530);
    expect(clock.convertMsToTick(Date.now())).toBe(530);
    heads.next({ number: 9n, timestamp: 7206n });
    expect(clock.getCurrentTick()).toBe(530);
    stored.next({ blockNumber: 9n, logs: [] });
    expect(clock.getCurrentTick()).toBe(560);
    dispose.mock.calls[0][0]();
  });
});
