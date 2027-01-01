"use client";

import { useId, useState } from "react";
import { Icon } from "../../components/icons.tsx";
import type { Language } from "../../lib/types.ts";
import { uiText } from "../../lib/ui-text.ts";
import styles from "./requirements.module.css";

const SHOWN_AT_FIRST = 2;

/**
 * The quotes a sentence rests on. Beside it in a wide window, where the first two stand open; under it in a narrow one, folded.
 * One button for both: the stylesheet shows its words for the width.
 */
export function Proofs({ quotes, language }: { quotes: readonly string[]; language: Language }) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const more = quotes.length - SHOWN_AT_FIRST;
  return (
    <div className={more > 0 ? styles.proofs : `${styles.proofs} ${styles.few}`}>
      <button type="button" aria-expanded={isOpen} aria-controls={id} onClick={() => setIsOpen(!isOpen)}>
        <span className={styles.narrow}>{uiText.quotes_count[language].replace("{n}", String(quotes.length))}</span>
        <span className={styles.wide}>{isOpen ? uiText.fold_quote[language] : uiText.quotes_more[language].replace("{n}", String(more))}</span>
        <Icon name="chevron" size={18} />
      </button>
      <ul id={id} className={isOpen ? styles.open : undefined}>
        {quotes.map((quote) => (
          <li key={quote}>{language === "pl" ? `„${quote}”` : `“${quote}”`}</li>
        ))}
      </ul>
    </div>
  );
}
