"use client";

import type { Language } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { copyNote, useCopy } from "./copy.ts";

/** A block of code with the button that copies exactly what stands in it. */
export function CopyBlock({
  text,
  name,
  className,
  language,
}: {
  text: string;
  /** What the block is, for who hears the buttons without seeing what stands beside them. */
  name: string;
  className: string;
  language: Language;
}) {
  const { state, copy } = useCopy();
  return (
    <div className="copy-block">
      <div className="copy-row">
        <span role="status">{copyNote(state, language)}</span>
        <button type="button" className="outlined" aria-label={`${uiText.copy[language]}: ${name}`} onClick={() => void copy(text)}>
          {uiText.copy[language]}
        </button>
      </div>
      <pre className={className}>
        <code>{text}</code>
      </pre>
    </div>
  );
}
