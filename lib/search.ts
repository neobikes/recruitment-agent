import type { Answer, SaidTurn, Talk } from "./types.ts";
import { folded, literal } from "./wording.ts";

// The search in the browser's own conversations: in the questions and the answers, not in the quotes. Pure: the browser
// runs it on the texts that came with the page.

/** A part of a text, from its first character to the one after its last. */
export interface Span {
  start: number;
  end: number;
}

export interface Snippet {
  from: "question" | "answer";
  text: string;
}

export interface FoundTalk {
  talk: Talk;
  /** The place of the first turn that holds every word; null when no word was asked for. */
  place: number | null;
  /** The words around the hit; null when the title holds them all, or when no word was asked for. */
  snippet: Snippet | null;
}

/** About as long as two lines of the list. */
const SNIPPET_CHARS = 70;
/** At most so much stands before the hit, also at the end of a text: the list cuts what goes past its second line. */
const BEFORE_HIT_CHARS = 24;
/** A shorter word is searched as it is. */
const STEM_FROM_CHARS = 5;
const STEM_CHARS = 3;

const LETTER_WITH_MARKS = /\P{M}\p{M}*/gu;
const OUTER_MARKS = /^[.,;:?!„”“"()]+|[.,;:?!„”“"()]+$/g;
const FINAL_VOWELS = /[aeiouy]+$/;

/** What the search reads of a turn. `versions` are the answers the chat shows: the first and the one in the last style. */
export function saidTurn(place: number, question: string, versions: readonly Pick<Answer, "text">[]): SaidTurn {
  return { place, question, answers: versions.map(({ text }) => text) };
}

/** A text folded letter by letter, with the place in the original of the letter each of its characters comes from. */
function foldedWithPlaces(text: string): { letters: string; places: Span[] } {
  let letters = "";
  const places: Span[] = [];
  for (const { 0: letter, index: start } of text.matchAll(LETTER_WITH_MARKS)) {
    const plain = folded(letter);
    letters += plain;
    for (let at = 0; at < plain.length; at += 1) places.push({ start, end: start + letter.length });
  }
  return { letters, places };
}

/** A pattern for each word of a query: the word without its final vowels, which a Polish case changes, or with them. */
function patternsOf(query: string): RegExp[] {
  return foldedWithPlaces(query)
    .letters.split(/\s+/)
    .map((word) => word.replace(OUTER_MARKS, ""))
    .filter((word) => word !== "")
    .map((word) => {
      const stem = word.length < STEM_FROM_CHARS ? word : word.replace(FINAL_VOWELS, "");
      if (stem === word || stem.length < STEM_CHARS) return new RegExp(literal(word), "g");
      return new RegExp(`${literal(stem)}(?:${literal(word.slice(stem.length))})?`, "g");
    });
}

function spansIn(text: string, patterns: readonly RegExp[]): Span[] {
  const { letters, places } = foldedWithPlaces(text);
  return patterns
    .flatMap((pattern) => [...letters.matchAll(pattern)])
    .map(({ 0: match, index }) => ({ start: places[index].start, end: places[index + match.length - 1].end }))
    .sort((a, b) => a.start - b.start);
}

/** Where the words of `query` stand in `text`, in their order there; two of them may overlap. */
export function matchesIn(text: string, query: string): Span[] {
  return spansIn(text, patternsOf(query));
}

/** Whether `letters`, a folded text, holds a match of each pattern. */
function holdsAll(letters: string, patterns: readonly RegExp[]): boolean {
  return patterns.every((pattern) => letters.search(pattern) !== -1);
}

/** The words of `text`, a single line, around `hit`. A word is cut only where it alone is longer than the snippet. */
function around(text: string, hit: Span): string {
  const from = Math.max(0, hit.start - BEFORE_HIT_CHARS);
  const to = Math.min(text.length, Math.max(from + SNIPPET_CHARS, hit.end));
  const wordStart = from === 0 ? 0 : text.indexOf(" ", from - 1) + 1;
  const wordEnd = to === text.length ? to : text.lastIndexOf(" ", to);
  const start = wordStart > 0 && wordStart <= hit.start ? wordStart : from;
  const end = wordEnd >= hit.end ? wordEnd : to;
  return `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}

/** `turn` holds every word: the first text with all of them is shown, or else the first with the first word. */
function snippetOf({ question, answers }: SaidTurn, patterns: readonly RegExp[]): Snippet {
  const texts: Snippet[] = [
    { from: "question", text: question },
    ...answers.map((text) => ({ from: "answer" as const, text })),
  ];
  const [first] = patterns;
  const chosen =
    texts.find(({ text }) => holdsAll(foldedWithPlaces(text).letters, patterns)) ??
    texts.find(({ text }) => holdsAll(foldedWithPlaces(text).letters, [first]));
  if (chosen === undefined) throw new Error("the turn does not hold the first word");
  const line = chosen.text.trim().replace(/\s+/g, " ");
  const [hit] = spansIn(line, [first]);
  return { from: chosen.from, text: around(line, hit) };
}

/** Folding is the slow part of a search, and a turn never changes: it is folded once, not with each letter typed. */
const foldedTurns = new WeakMap<SaidTurn, string>();

function lettersOf(turn: SaidTurn): string {
  const ready = foldedTurns.get(turn);
  if (ready !== undefined) return ready;
  // A line apart, so that no word is found across two texts.
  const { letters } = foldedWithPlaces([turn.question, ...turn.answers].join("\n"));
  foldedTurns.set(turn, letters);
  return letters;
}

/** The conversations with a turn that holds every word of `query`, in their order; all of them when it holds no word. */
export function searchTalks(talks: readonly Talk[], query: string): FoundTalk[] {
  const patterns = patternsOf(query);
  if (patterns.length === 0) return talks.map((talk) => ({ talk, place: null, snippet: null }));
  return talks.flatMap((talk) => {
    const turn = talk.turns.find((each) => holdsAll(lettersOf(each), patterns));
    if (turn === undefined) return [];
    const isInTitle = holdsAll(foldedWithPlaces(talk.title).letters, patterns);
    return [{ talk, place: turn.place, snippet: isInTitle ? null : snippetOf(turn, patterns) }];
  });
}
