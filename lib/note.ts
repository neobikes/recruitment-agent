import type { Language, PerLanguage, ShownTurn } from "./types.ts";
import { uiText } from "./ui-text.ts";

// The note of a conversation: what its answers rest on, the limits among that, and what is left to ask the candidate.
// Pure: the chat builds it from the turns on the screen.

export interface NoteQuote {
  title: string;
  quote: string;
}

/** A question and the parts of it that the approved text does not answer. */
export interface OpenQuestion {
  question: string;
  gaps: string[];
  language: Language;
}

export interface Note {
  established: NoteQuote[];
  limits: NoteQuote[];
  toAsk: OpenQuestion[];
}

/** A text in the quotation marks of the language it stands in. */
export const QUOTATION: PerLanguage<(text: string) => string> = {
  pl: (text) => `„${text}”`,
  en: (text) => `“${text}”`,
};

export function noteOf(turns: readonly ShownTurn[]): Note {
  const established: NoteQuote[] = [];
  const limits: NoteQuote[] = [];
  const toAsk: OpenQuestion[] = [];
  const seen = new Set<string>();
  for (const { question, answer } of turns) {
    const { missing: gaps, language } = answer;
    if (gaps.length > 0) toAsk.push({ question, gaps, language });
    for (const { id, title, kind, quote } of answer.sources) {
      const key = `${id}\n${quote}`;
      if (seen.has(key)) continue;
      seen.add(key);
      (kind === "limitation" ? limits : established).push({ title, quote });
    }
  }
  return { established, limits, toAsk };
}

/** The note as plain text; `headings` are the two that name the candidate. */
export function noteText(note: Note, headings: { title: string; toAsk: string }, language: Language): string {
  // The approved text is Polish, whatever the language of the note.
  const quoted = (items: readonly NoteQuote[]) => items.map(({ title, quote }) => `${title}: ${QUOTATION.pl(quote)}`);
  const open = note.toAsk.map(
    ({ question, gaps, language: spoken }) =>
      `${QUOTATION[spoken](question.replace(/\s+/g, " "))} ${gaps.join(" ")}`,
  );
  const part = (heading: string, items: readonly string[]) => [
    "",
    heading,
    ...(items.length === 0 ? [uiText.note_empty[language]] : items).map((item) => `- ${item}`),
  ];
  return [
    headings.title,
    ...part(uiText.note_established[language], quoted(note.established)),
    ...part(uiText.note_limits[language], quoted(note.limits)),
    ...part(headings.toAsk, open),
  ].join("\n");
}
