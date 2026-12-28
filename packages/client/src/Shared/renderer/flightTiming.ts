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
  const departure = context.convertTickToMs(departureTick);
  const arrival = context.convertTickToMs(arrivalTick);
  const duration = arrival - departure;
  const tickDuration = arrivalTick - departureTick;
  const hasClock = Number.isFinite(duration) && duration > 0;
  const confirmedProgress = hasClock
    ? (now - departure) / duration
    : tickDuration > 0
      ? (currentTick - departureTick) / tickDuration
      : 0;
  const animationDeparture = context.convertTickToMs(departureTick, true);
  const tickerRate = context.getCurrentTickerRate();
  return {
    confirmedProgress,
    animationProgress:
      hasClock && Number.isFinite(animationDeparture)
        ? (now - animationDeparture) / duration
        : confirmedProgress,
    // Use the same tick as the arrival check. Timestamp conversion can sample a
    // later millisecond than the frame and round the label up by one second.
    timeLeft:
      tickDuration > 0 && Number.isFinite(tickerRate) && tickerRate > 0
        ? Math.max(0, Math.ceil((arrivalTick - currentTick) / tickerRate))
        : undefined,
  };
}
