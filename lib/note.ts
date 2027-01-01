import type { Language, PerLanguage, ShownTurn } from "./types.ts";
import { uiText } from "./ui-text.ts";

// The note of a conversation: what its answers rest on, the limits among that, and what is left to ask the candidate.
// Pure: the chat builds it from the turns on the screen.

/** What was quoted from one fragment of the approved text. */
export interface NoteGroup {
  title: string;
  /** Of the title: a translated quote stands here as its Polish line, its title does not. */
  titleLanguage: Language;
  quotes: string[];
}

/** A question and the parts of it that the approved text does not answer. */
export interface OpenQuestion {
  question: string;
  gaps: string[];
  language: Language;
}

export interface Note {
  established: NoteGroup[];
  limits: string[];
  toAsk: OpenQuestion[];
}

/** A text in the quotation marks of the language it stands in. */
export const QUOTATION: PerLanguage<(text: string) => string> = {
  pl: (text) => `„${text}”`,
  en: (text) => `“${text}”`,
};

/** A question asked again, in other spaces or another case, is the same one. */
function questionKey(question: string): string {
  return question.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Every fragment, quote, question and gap stands once, where the conversation first met it. */
export function noteOf(turns: readonly ShownTurn[]): Note {
  const established = new Map<number, NoteGroup>();
  const limits: string[] = [];
  const toAsk = new Map<string, OpenQuestion>();
  const addOnce = (list: string[], text: string) => {
    if (!list.includes(text)) list.push(text);
  };
  for (const { question, answer } of turns) {
    const { missing, language } = answer;
    if (missing.length > 0) {
      const key = questionKey(question);
      const open = toAsk.get(key) ?? { question, gaps: [], language };
      toAsk.set(key, open);
      for (const gap of missing) addOnce(open.gaps, gap);
    }
    for (const { id, title, kind, quote: shown, original } of answer.sources) {
      const quote = original ?? shown;
      if (kind === "limitation") {
        addOnce(limits, quote);
        continue;
      }
      const group = established.get(id) ?? { title, titleLanguage: original === undefined ? "pl" : "en", quotes: [] };
      established.set(id, group);
      addOnce(group.quotes, quote);
    }
  }
  return { established: [...established.values()], limits, toAsk: [...toAsk.values()] };
}

/** The note as plain text; `headings` are the two that name the candidate. */
export function noteText(note: Note, headings: { title: string; toAsk: string }, language: Language): string {
  // The approved text is Polish, whatever the language of the note.
  const established = note.established.map(({ title, quotes }) =>
    [title, ...quotes.map((quote) => `  ${QUOTATION.pl(quote)}`)].join("\n"),
  );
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
    ...part(uiText.note_established[language], established),
    ...part(uiText.note_limits[language], note.limits.map(QUOTATION.pl)),
    ...part(headings.toAsk, open),
  ].join("\n");
}
