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

/** 队列里的下一笔要等当前锁释放后再执行。 */
export function waitForPendingIdle() {
  if (pending === undefined) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const stop = subscribePending(() => {
      if (pending !== undefined) return;
      stop();
      resolve();
    });
  });
}
