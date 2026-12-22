import { getComponentValue } from "@latticexyz/recs";
import { singletonEntity } from "@latticexyz/store-sync/recs";
import type { ClientComponents } from "@mud/createClientComponents";

interface MoveUtilsConfig {
  components: ClientComponents;
}

export class TickerUtils {
  private components: ClientComponents;

  public constructor({ components }: MoveUtilsConfig) {
    this.components = components;
  }

  public getCurrentTick(): number {
    const { Ticker } = this.components;
    const tickerData = getComponentValue(Ticker, singletonEntity);
    if (!tickerData) {
      throw new Error("Game not started");
    }
    const rate = Number(tickerData.tickRate);
    const preTickNumber = Number(tickerData.tickNumber);
    const preTimestamp = Number(tickerData.timestamp);

    if (tickerData.paused) {
      return preTickNumber;
    } else {
      const now = Date.now();
      const currentTimestamp = Math.max(
        preTimestamp,
        Math.floor(
          (now + this.components.getGameClockOffsetMs(now, preTimestamp)) /
            1000,
        ),
      );
      const newTickNumber =
        preTickNumber + (currentTimestamp - preTimestamp) * rate;
      return newTickNumber;
    }
  }

  public getCurrentTickerRate(): number {
    const { Ticker } = this.components;
    const tickerData = getComponentValue(Ticker, singletonEntity);
    if (!tickerData) {
      throw new Error("Game not started");
    }
    return Number(tickerData.tickRate);
  }

  public convertTickToMs(tick: number, animateVoyage = false): number {
    const { Ticker } = this.components;
    const tickerData = getComponentValue(Ticker, singletonEntity);
    if (!tickerData) {
      throw new Error("Game not started");
    }

    const rate = Number(tickerData.tickRate);
    const preTickNumber = Number(tickerData.tickNumber);
    const preTimestamp = Number(tickerData.timestamp);

    if (tickerData.paused) {
      return Date.now() + 1000 * ((tick - preTickNumber) / rate);
    } else {
      const now = Date.now();
      const offset = animateVoyage
        ? this.components.getVoyageAnimationClockOffsetMs(now, preTimestamp)
        : this.components.getGameClockOffsetMs(now, preTimestamp);
      return Math.floor(
        1000 * ((tick - preTickNumber) / rate + preTimestamp) - offset,
      );
    }
  }

  public convertMsToTick(timestampMs: number): number {
    const { Ticker } = this.components;
    const tickerData = getComponentValue(Ticker, singletonEntity);
    if (!tickerData) {
      throw new Error("Game not started");
    }

    const rate = Number(tickerData.tickRate);
    const preTickNumber = Number(tickerData.tickNumber);
    const preTimestamp = Number(tickerData.timestamp);

    if (tickerData.paused) {
      return (
        Math.floor(((timestampMs - Date.now()) / 1000) * rate) + preTickNumber
      );
    } else {
      return (
        Math.floor(
          ((timestampMs +
            this.components.getGameClockOffsetMs(Date.now(), preTimestamp)) /
            1000 -
            preTimestamp) *
            rate,
        ) + preTickNumber
      );
    }
  }

  // PUNK
  // public tickerRangeToTime(left: number, right: number): number {
  //   const { Ticker } = this.components;
  //   const tickerData = getComponentValue(Ticker, singletonEntity);
  //   if (!tickerData) {
  //     throw new Error("Game not started");
  //   }
  //   const rate = Number(tickerData.tickRate);
  //   const tickerRange = Math.abs(right - left);
  //   const timeRange = Math.floor(tickerRange / rate);
  //   return timeRange;
  // }
}
