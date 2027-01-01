import { z } from "zod";
import { type Labelled, labelledIn } from "./labels.ts";
import { languageOf } from "./language.ts";
import { allLines, groundOf } from "./lines.ts";
import { comesFrom, mended, mendedGap } from "./mend.ts";
import { sentencesIn } from "./sentences.ts";
import {
  ANSWERED_KINDS,
  type Ask,
  type AskKind,
  type Candidate,
  type Draft,
  type Language,
  type NoticeId,
  type Reply,
  type ReplyPart,
  TOLD_KINDS,
} from "./types.ts";
import { literal, terms } from "./wording.ts";

// The reply as the model writes it, and what the code makes of it before any check: the lines by their text, the kinds of the
// pieces as the sentences of the code, dates in words. What only the visitor's note asked for is left out here. Pure.

/** The schema of the model's reply; the order of the fields is the order it writes them in. */
export function draftSchema({ fragments, profile }: Pick<Candidate, "fragments" | "profile">): z.ZodType<Draft> {
  return z.object({
    language: z.enum(["pl", "en", "other"]),
    asks: z.array(z.object({ words: z.string(), kind: z.enum([...ANSWERED_KINDS, ...TOLD_KINDS]) })),
    no_data: z.string(),
    parts: z.array(
      z.object({
        type: z.enum(["fact", "estimate", "gap"]),
        lines: z.array(z.enum(allLines(fragments).map(({ id }) => id))),
        text: z.string(),
        answers: z.array(z.number().int()),
      }),
    ),
    question_back: z.string().nullable(),
    links: z.array(z.enum(profile.links.map(({ id }) => id))),
  });
}

/** The sentence of the code that a kind brings. */
export const NOTICE_OF: Partial<Record<AskKind, NoticeId>> = {
  ...Object.fromEntries(TOLD_KINDS.map((kind) => [kind, kind === "other_jobs" ? "other_recruitments" : kind])),
  send: "link",
  traits: "traits",
};
const ASKS_BACK: readonly AskKind[] = ["unclear", "ask_me"];
/** The words that say "not known" and no more: „brak doświadczenia” or "no" after a piece would be a claim that no line carries. */
const NOT_KNOWN: readonly string[] = [
  "brak", "brak danych", "brak informacji", "brak info", "bd", "b/d", "b.d.", "nie wiem", "nie wiadomo", "nie podano",
  "nie mam danych", "nie mam informacji", "nieznane", "nieznany", "nieznana",
  "unknown", "not known", "don't know", "i don't know", "do not know", "i do not know", "no data", "no information", "no info",
  "not stated", "not specified", "not mentioned", "none given", "n/a", "null",
];

/** Lower-cased, with one kind of space and of quotation mark: how a copy of the visitor's words is found. */
function plain(text: string): string {
  return text.normalize("NFC").toLowerCase().replace(/[„”“«»]/g, '"').replace(/’/g, "'").replace(/\s+/g, " ").trim();
}

/** Whether a piece stands in a text: copied, or in its words. */
export function standsIn(words: string, text: string): boolean {
  return plain(text).includes(plain(words)) || comesFrom(words, text);
}

function withoutMark(words: string, { label }: Labelled): string {
  return words.trim().startsWith(label) ? words.trim().slice(label.length).trim() : words.trim();
}

/** The asks with the marks of the visitor's list. */
function labelled(asks: Draft["asks"], question: string): Ask[] {
  const list = labelledIn(question);
  return asks.map(({ words, kind }, at) => {
    const own =
      list.find(({ start, end }) => plain(question.slice(start, end)).includes(plain(words))) ??
      list.find(({ label }) => words.trim().startsWith(label)) ??
      (list.length === asks.length ? list[at] : undefined);
    return own === undefined ? { words: words.trim(), kind, label: null } : { words: withoutMark(words, own), kind, label: own.label };
  });
}

/** The visitor's own word for "not known"; null for any other word and for one that the message does not hold. */
function noDataOf(word: string, question: string): string | null {
  const said = plain(word);
  // Whole: „bd” stands in „subdomeny” too.
  const isHeld = NOT_KNOWN.includes(said) && new RegExp(terms(literal(said)), "u").test(plain(question));
  return isHeld ? word.trim() : null;
}

export interface ReadContext {
  question: string;
  /** The visitor's note, null when the message has none. */
  mind: string | null;
  candidate: Pick<Candidate, "fragments">;
  /** Whether the assistant's last answer ended in a question of its own: it never asks twice in a row. */
  hasJustAsked: boolean;
}

export function readDraft(draft: Draft, { question, mind, candidate, hasJustAsked }: ReadContext): Reply {
  const written = languageOf(draft.parts.map(({ text }) => text).join("\n"));
  // “Other” over Polish texts was meant for no third language.
  const isOther = draft.language === "other" && written !== "pl";
  const language: Language = draft.language === "other" ? (written === "pl" ? "pl" : "en") : draft.language;

  const isOfNote = ({ words }: { words: string }): boolean =>
    mind !== null && !standsIn(words, question) && standsIn(words, mind);
  const kept = draft.asks.flatMap((ask, at) => (isOfNote(ask) ? [] : [at]));
  const asks = labelled(kept.map((at) => draft.asks[at]), question);

  const parts = draft.parts.flatMap((part): ReplyPart[] => {
    const named = part.answers.map((place) => place - 1).filter((at) => draft.asks[at] !== undefined);
    const answers = [...new Set(named.map((at) => kept.indexOf(at)).filter((at) => at !== -1))];
    if (named.length > 0 && answers.length === 0) return [];
    // The code writes the visitor's mark before the text itself.
    const mark = asks[answers[0]]?.label ?? null;
    const written = mended(part.text, language);
    const text = mark !== null && written.startsWith(mark) ? written.slice(mark.length).trimStart() : written;
    return [
      {
        type: part.type,
        grounds: [...new Set(part.lines)].flatMap((id) => groundOf(candidate.fragments, id) ?? []),
        text: part.type === "gap" ? mendedGap(text, question) : text,
        answers: answers.length === 0 && asks.length === 1 ? [0] : answers,
      },
    ];
  });

  const back = draft.question_back === null ? "" : mended(draft.question_back, language);
  const mayAsk = !hasJustAsked && asks.some(({ kind }) => ASKS_BACK.includes(kind));
  return {
    language,
    isOther,
    asks,
    parts,
    notices: [...new Set(asks.flatMap(({ kind }) => NOTICE_OF[kind] ?? []))],
    noData: noDataOf(draft.no_data, question),
    questionBack: mayAsk && back.endsWith("?") && sentencesIn(back).length === 1 ? back : null,
    links: draft.links,
  };
}
