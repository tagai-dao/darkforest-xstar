import type { RendererGameContext } from "./Renderer";

export function getFlightTiming(
  context: Pick<RendererGameContext, "convertTickToMs">,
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
  return {
    confirmedProgress,
    animationProgress:
      hasClock && Number.isFinite(animationDeparture)
        ? (now - animationDeparture) / duration
        : confirmedProgress,
    timeLeft: hasClock
      ? Math.max(0, Math.ceil((arrival - now) / 1000))
      : undefined,
  };
}
