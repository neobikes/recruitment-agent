import type { ApprovedLine, Fragment, Ground, Language } from "./types.ts";

// Reads of the approved text. Pure.

/** An approved line and the fragment it stands in. */
export interface PlacedLine extends ApprovedLine {
  fragment: number;
}

export function allLines(fragments: readonly Fragment[]): PlacedLine[] {
  return fragments.flatMap(({ id, lines }) => lines.map((line) => ({ ...line, fragment: id })));
}

/** What a part rests on when it names the line `id`; undefined when there is no such line. */
export function groundOf(fragments: readonly Fragment[], id: string): Ground | undefined {
  const line = allLines(fragments).find((each) => each.id === id);
  return line && { fragment: line.fragment, pl: line.pl, en: line.en };
}

/** The ground as an answer in `language` shows it. */
export function shownQuote({ pl, en }: Ground, language: Language): { quote: string; original?: string } {
  return language === "en" && en !== null ? { quote: en, original: pl } : { quote: pl };
}

/** The id of the line an answer quoted, in either language; undefined once the line has been reworded or dropped. */
export function lineIdOf(fragments: readonly Fragment[], quote: string): string | undefined {
  return allLines(fragments).find(({ pl, en }) => pl === quote || en === quote)?.id;
}

/** Every approved line in one language. */
export function textsIn(fragments: readonly Fragment[], language: Language): string[] {
  return allLines(fragments).map((line) => line[language]);
}
