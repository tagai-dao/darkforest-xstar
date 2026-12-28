import type { RendererGameContext } from "./Renderer";

export function getFlightTiming(
  context: Pick<
    RendererGameContext,
    "convertTickToMs" | "getCurrentTickerRate"
  >,
  now: number,
  currentTick: number,
  departureTick: number,
  arrivalTick: number,
) {
  const departure = context.convertTickToMs(departureTick, false, now);
  const arrival = context.convertTickToMs(arrivalTick, false, now);
  const duration = arrival - departure;
  const tickDuration = arrivalTick - departureTick;
  const hasClock = Number.isFinite(duration) && duration > 0;
  const confirmedProgress = hasClock
    ? (now - departure) / duration
    : tickDuration > 0
      ? (currentTick - departureTick) / tickDuration
      : 0;
  const animationDeparture = context.convertTickToMs(departureTick, true, now);
  const tickerRate = context.getCurrentTickerRate();
  // 区块之间沿用飞船动画时钟，暂停或同步停滞时也跟随动画停止。
  const animationLeadMs =
    Number.isFinite(animationDeparture) && hasClock
      ? Math.max(0, departure - animationDeparture)
      : 0;
  const remainingTicks = arrivalTick - currentTick;
  return {
    confirmedProgress,
    animationProgress:
      hasClock && Number.isFinite(animationDeparture)
        ? (now - animationDeparture) / duration
        : confirmedProgress,
    // 动画可以领先已确认进度，实际抵达前至少显示 1 秒。
    timeLeft:
      tickDuration > 0 && Number.isFinite(tickerRate) && tickerRate > 0
        ? Math.max(
            remainingTicks > 0 ? 1 : 0,
            Math.ceil(remainingTicks / tickerRate - animationLeadMs / 1000),
          )
        : undefined,
  };
}
