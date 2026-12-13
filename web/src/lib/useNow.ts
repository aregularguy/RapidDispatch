"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * The current time, refreshed every `intervalMs`, for "waiting 4 min" style labels.
 * Returns null while prerendering on the server: with cacheComponents, Next.js 16 would otherwise
 * freeze Date.now() into the static shell at build time. The browser fills it in after hydration.
 */
export function useNow(intervalMs: number): number | null {
  const subscribe = useCallback(
    (onTick: () => void) => {
      const id = setInterval(onTick, intervalMs);
      return () => clearInterval(id);
    },
    [intervalMs],
  );
  // Rounded to the interval so repeated reads between ticks return the same value, as React requires.
  const getSnapshot = useCallback(() => Math.floor(Date.now() / intervalMs) * intervalMs, [intervalMs]);
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}
