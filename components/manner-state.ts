import { useState, useSyncExternalStore } from "react";
import { carried, type MannerState, NOTHING_SET } from "../lib/kept-manner.ts";
import { askedStyle } from "../lib/style.ts";
import type { MindNote } from "../lib/types.ts";

// How the visitor wants the answers of one conversation: the switch and the note of `mind`. The browser's tab keeps
// it, with the conversation's id, so a reload brings back what stood there and another conversation begins with what
// `carried` leaves of it.

const STORAGE_KEY = "agent2_manner";

interface StoredManner extends MannerState {
  /** Null before the conversation's first answer. */
  conversationId: string | null;
}

/** A tab open since before this version may hold a style that is no longer offered, and no `isCarried`. */
type KeptManner = Omit<StoredManner, "isCarried"> & Partial<Pick<StoredManner, "isCarried">>;

function stored(conversationId: string | null): MannerState {
  const record = sessionStorage.getItem(STORAGE_KEY);
  if (record === null) return NOTHING_SET;
  const { conversationId: owner, style, note, draft, isCarried = false } = JSON.parse(record) as KeptManner;
  const state: MannerState = { style: askedStyle(style.concise), note, draft, isCarried };
  return owner === conversationId ? state : carried(state);
}

function createManner(ofConversation: string | null) {
  let conversationId = ofConversation;
  /** Null until the browser first asks for it: the server has no storage. */
  let state: MannerState | null = null;
  const listeners = new Set<() => void>();

  const read = () => (state ??= stored(conversationId));
  function change(changes: Partial<MannerState>) {
    state = { ...read(), ...changes };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ conversationId, ...state } satisfies StoredManner));
    for (const listener of listeners) listener();
  }

  return {
    read,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setConcise: (concise: boolean) => change({ style: askedStyle(concise) }),
    edit: (draft: MindNote) => change({ draft }),
    /** Puts the panel's draft in force. */
    turnOn() {
      const { text, repeat } = read().draft;
      change({ note: { text: text.trim(), repeat }, isCarried: false });
    },
    turnOff: () => change({ note: null, isCarried: false }),
    /** The conversation got its id with its first answer, or lost it: null. */
    belongsTo(id: string | null) {
      conversationId = id;
      change({});
    },
    /** The message `sent` went with is answered: a `once` note goes, but never one put in force meanwhile. */
    spend(sent: MindNote | null) {
      if (sent?.repeat === "once" && read().note === sent) change({ note: null });
    },
    /** For a new conversation. */
    clear() {
      conversationId = null;
      change(carried(read()));
    },
  };
}

export type Manner = ReturnType<typeof createManner>;

/** `conversationId` is the one the page opened with; later ones come through `belongsTo` and `clear`. */
export function useManner(conversationId: string | null): [MannerState, Manner] {
  const [manner] = useState(() => createManner(conversationId));
  return [useSyncExternalStore(manner.subscribe, manner.read, () => NOTHING_SET), manner];
}
