"use client";

import { useId, useState } from "react";
import { Icon } from "../../components/icons.tsx";
import type { Bar, CareerScale } from "../../lib/career.ts";
import type { Language } from "../../lib/types.ts";
import styles from "./requirements.module.css";

export interface ShownEntry {
  what: string;
  when: string;
  quotes: readonly string[];
}

function Bars({ bars, ticks }: { bars: readonly Bar[]; ticks: CareerScale["ticks"] }) {
  return (
    <svg className={styles.bars} aria-hidden="true">
      {ticks.map(({ year, x }) => (
        <line key={year} x1={`${x}%`} x2={`${x}%`} y1="0" y2="100%" />
      ))}
      {bars.map(({ x, width, isOutlined }) => (
        <rect key={x} className={isOutlined ? styles.outlined : undefined} x={`${x}%`} width={`${width}%`} y="20%" height="60%" />
      ))}
    </svg>
  );
}

function Entry({ entry: { what, when, quotes }, bars, ticks, language }: { entry: ShownEntry; bars: readonly Bar[]; ticks: CareerScale["ticks"]; language: Language }) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <li>
      <button type="button" aria-expanded={isOpen} aria-controls={id} onClick={() => setIsOpen(!isOpen)}>
        <span className={styles.what}>
          {what}
          <Icon name="chevron" size={18} />
        </span>
        <span className={styles.when}>{when}</span>
        <Bars bars={bars} ticks={ticks} />
      </button>
      <ul id={id} hidden={!isOpen}>
        {quotes.map((quote) => (
          <li key={quote}>{language === "pl" ? `„${quote}”` : `“${quote}”`}</li>
        ))}
      </ul>
    </li>
  );
}

/** The entries on one scale of years. The bars are drawn for the eye alone: the dates stand beside them in words. */
export function Career({ entries, scale: { bars, ticks }, language }: { entries: readonly ShownEntry[]; scale: CareerScale; language: Language }) {
  return (
    <div className={styles.career}>
      <svg className={styles.years} aria-hidden="true">
        {ticks.map(({ year, x }) => (
          <text key={year} x={`${x}%`} y="1em">
            {year}
          </text>
        ))}
      </svg>
      <ol>
        {entries.map((entry, at) => (
          <Entry key={at} entry={entry} bars={bars[at]} ticks={ticks} language={language} />
        ))}
      </ol>
    </div>
  );
}
