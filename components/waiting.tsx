import { useEffect, useRef, useState } from "react";
import type { Language } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";

/**
 * After how long the second line comes: half of the answers of Claude Opus 5.6 came within about 6 s, and the longest rewrite seen
 * took 13 s.
 */
const LONG_AFTER_MS = { answer: 8_000, rewrite: 13_000 };

/** Stands where an answer or a rewrite will: `line` at once, and under it, once the wait is long, that it still goes on. */
export function Waiting({ work, line, language }: { work: keyof typeof LONG_AFTER_MS; line: string; language: Language }) {
  const [isLong, setIsLong] = useState(false);
  const lines = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const timer = setTimeout(() => setIsLong(true), LONG_AFTER_MS[work]);
    return () => clearTimeout(timer);
  }, [work]);
  // A rewrite is asked for at the foot of the screen and stands beside the first answer or under it: the view moves only
  // as far as it must, and again for the second line. The page itself brings the question of an answer into view.
  useEffect(() => {
    if (work === "rewrite") lines.current?.scrollIntoView({ block: "nearest" });
  }, [work, isLong]);
  return (
    <div ref={lines} className="waiting" role="status">
      <p>{line}</p>
      {isLong ? <p>{uiText.still_working[language]}</p> : null}
    </div>
  );
}
