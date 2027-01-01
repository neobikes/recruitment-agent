import { useSyncExternalStore } from "react";
import { warsawDay } from "../lib/limits.ts";

// The day on the clock in Warsaw, read again when the tab comes back into view: a page may stand open for days.

function subscribe(changed: () => void) {
  document.addEventListener("visibilitychange", changed);
  window.addEventListener("pageshow", changed);
  return () => {
    document.removeEventListener("visibilitychange", changed);
    window.removeEventListener("pageshow", changed);
  };
}

/** `YYYY-MM-DD`; until the page has started, `served`: the day by the server's clock, or null for nothing yet. */
export function useToday(served: string | null): string | null {
  return useSyncExternalStore(subscribe, () => warsawDay(new Date()), () => served);
}
