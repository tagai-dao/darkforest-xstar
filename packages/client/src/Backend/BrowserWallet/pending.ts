// One synchronous lock for the entire browser operation, including multi-step orders.
let pending: string | undefined;
const listeners = new Set<() => void>();
export function subscribePending(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export const pendingAction = () => pending;
export function beginAction(action: string) {
  if (pending !== undefined) return;
  pending = action;
  for (const notify of listeners) notify();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    pending = undefined;
    for (const notify of listeners) notify();
  };
}
