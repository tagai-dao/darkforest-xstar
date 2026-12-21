import type { QueuedArrival, WorldCoords } from "@df/types";

type Leg = Pick<QueuedArrival, "fromPlanet" | "toPlanet" | "departureTick"> & {
  eventId: string;
};

// A move can resolve in the same block it launched. Keep the arrival's
// camera change behind the actual muzzle animation, not a wall clock timer.
export class CannonCamera {
  private active?: Leg;
  private arrival?: () => void;
  begin(flight: Leg) {
    this.finish();
    this.active = flight;
  }
  defer(flight: Leg, play: () => void) {
    const active = this.active;
    if (
      !active ||
      active.eventId !== flight.eventId ||
      active.fromPlanet !== flight.fromPlanet ||
      active.toPlanet !== flight.toPlanet ||
      active.departureTick !== flight.departureTick
    )
      return false;
    this.arrival ??= play;
    return true;
  }
  finish() {
    const play = this.arrival;
    this.clear();
    play?.();
  }
  clear() {
    this.arrival = undefined;
    this.active = undefined;
  }
}

// Frame both planets in the map area left of the desktop side panels.
export function cannonFrame(
  from: WorldCoords,
  to: WorldCoords,
  radius: number,
  w: number,
  h: number,
) {
  const sidebar = w >= 800 ? Math.min(360, w * 0.34) : 0;
  const width = w - sidebar;
  const scale = Math.max(
    Math.abs(to.x - from.x) / (width * 0.62),
    Math.abs(to.y - from.y) / (h * 0.55),
    radius / Math.min(66, width * 0.115, h * 0.115),
  );
  return {
    center: {
      x: (from.x + to.x + sidebar * scale) / 2,
      y: (from.y + to.y) / 2,
    },
    width: scale * w,
  };
}
