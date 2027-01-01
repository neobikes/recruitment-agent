"use client";

import { useEffect, useRef, useState } from "react";
import type { Answer, Language } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";

/** How long the page says how a copying ended. */
const TOLD_MS = 5000;

export type CopyState = "idle" | "copied" | "failed";

export interface Copying {
  /** How the last copying ended, for a few seconds. */
  state: CopyState;
  copy: (text: string) => Promise<void>;
  /** Takes away what is said of the last copying, one still on its way included. */
  reset: () => void;
}

export function useCopy(): Copying {
  // An object for each copying, so that one that ends as the last did is told for its whole time.
  const [ended, setEnded] = useState<{ state: CopyState } | null>(null);
  const latest = useRef(0);

  useEffect(() => {
    if (ended === null) return;
    const timer = setTimeout(() => setEnded(null), TOLD_MS);
    return () => clearTimeout(timer);
  }, [ended]);

  function reset() {
    latest.current += 1;
    setEnded(null);
  }

  async function copy(text: string) {
    reset();
    const own = latest.current;
    let state: CopyState = "copied";
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      state = "failed";
    }
    if (own === latest.current) setEnded({ state });
  }

  return { state: ended?.state ?? "idle", copy, reset };
}

/** What the page says of a copying; null when there is nothing to say. */
export function copyNote(state: CopyState, language: Language): string | null {
  return state === "idle" ? null : uiText[state === "copied" ? "copied" : "copy_failed"][language];
}

/** An answer as it is copied: its words, then the links that stand under it. */
export function copiedAnswer(text: string, links: Answer["links"]): string {
  if (links.length === 0) return text;
  return [text, "", ...links.map(({ label, url }) => `${label}: ${url}`)].join("\n");
}
