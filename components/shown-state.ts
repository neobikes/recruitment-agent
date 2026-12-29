import { useState, useSyncExternalStore } from "react";

// What of the chat a press hides and shows again: the sources and the quotes, the list of conversations, the snow. The
// browser's tab keeps the choice, so whoever opens the chat in it next finds it so; a new tab shows them all.

export type Part = "sources" | "talks" | "snow";

const HIDDEN = "hidden";

function createShown(part: Part) {
  const storageKey = `agent2_${part}`;
  /** Null until the browser first asks for it: the server has no storage. */
  let isShown: boolean | null = null;
  const listeners = new Set<() => void>();
  const read = () => (isShown ??= sessionStorage.getItem(storageKey) !== HIDDEN);
  return {
    read,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    toggle() {
      isShown = !read();
      if (isShown) sessionStorage.removeItem(storageKey);
      else sessionStorage.setItem(storageKey, HIDDEN);
      for (const listener of listeners) listener();
    },
  };
}

/** Whether `part` is shown, and what turns that round. On the server, and until the page has started, it is. */
export function useShown(part: Part): [boolean, () => void] {
  const [shown] = useState(() => createShown(part));
  return [useSyncExternalStore(shown.subscribe, shown.read, () => true), shown.toggle];
}
