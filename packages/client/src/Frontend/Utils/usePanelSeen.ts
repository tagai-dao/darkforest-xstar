import { useEffect, useMemo, useState } from "react";

function readSeen(key: string): Set<string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    if (Array.isArray(saved)) {
      return new Set(
        saved.filter((id): id is string => typeof id === "string"),
      );
    }
  } catch {
    // 本地存储不可用时，从本次页面开始记录。
  }
  return new Set();
}

export function updatePanelSeen(
  seen: ReadonlySet<string>,
  ids: readonly string[],
  open: boolean,
  forgetRemoved: boolean,
): ReadonlySet<string> {
  if (!open && !forgetRemoved) return seen;
  const next = forgetRemoved
    ? new Set(ids.filter((id) => seen.has(id)))
    : new Set(seen);
  if (open) for (const id of ids) next.add(id);
  return next.size === seen.size && [...next].every((id) => seen.has(id))
    ? seen
    : next;
}

export function usePanelSeen(
  key: string,
  ids: readonly string[],
  open: boolean,
  ready: boolean,
  forgetRemoved = false,
) {
  const saved = useMemo(() => readSeen(key), [key]);
  const [state, setState] = useState<{
    key: string;
    ids: ReadonlySet<string>;
  }>();
  const seen = state?.key === key ? state.ids : saved;

  useEffect(() => {
    if (!ready) return;
    const next = updatePanelSeen(seen, ids, open, forgetRemoved);
    if (next === seen) return;
    setState({ key, ids: next });
    try {
      localStorage.setItem(key, JSON.stringify([...next]));
    } catch {
      // 本次页面仍然记住已读状态。
    }
  }, [key, ids, open, ready, seen, forgetRemoved]);

  return seen;
}
