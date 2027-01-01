// What a piece of an answer may not lose or gain when it is written in other words: its figures and names, whether it
// denies, and what narrows it. Pure.

import { unbound } from "./grounding.ts";
import type { Language } from "./types.ts";
import { comesFrom } from "./mend.ts";
import { sentencesIn } from "./sentences.ts";
import { BEFORE_LAUNCH, NOT_LAUNCHED, terms, TESTS_ALONE, wordsOf } from "./wording.ts";

interface Kept {
  what: string;
  words: RegExp;
}

function kept(what: string, ...phrases: string[]): Kept {
  return { what, words: new RegExp(terms(...phrases), "iu") };
}

const DENIAL = kept(
  "what is denied",
  ...wordsOf("nie nigdy wcale żad- brak- bez no not never none nothing without lacks? cannot \\p{L}+n't"),
);
const NARROWINGS: readonly Kept[] = [
  kept("that it is at a basic level", ...wordsOf("podstaw- basic- fundamentals beginner-")),
  kept("that it was in tests", "test(?!er)\\p{L}*"),
  kept("that it is only planned", ...wordsOf("planow- planuj- planach planie planned plans docelow- zamierz- intend- chce chciałby wants?")),
  kept(
    "that it is one or the only one",
    ...wordsOf(`jed(?:en|n-) tylko wyłącznie jedyn- sam(?:a|o|ego|ej|emu)? one only single sole alone just himself
    herself`),
  ),
  kept("that it is so in part", ...wordsOf("częściow- partly partially")),
  kept("that it is almost so", ...wordsOf("prawie niemal niecał- niespełna almost nearly")),
  kept("that it is only now and then", ...wordsOf("dorywcz- occasional- part-time")),
];

const ABOUT = new RegExp(
  `${terms(
    ...wordsOf("około ponad prawie niecał- niespełna blisko about over almost nearly under around roughly"),
    "mniej więcej",
    "(?:more|less|fewer) than",
  )} ((?:\\S+ ?){1,2})`,
  "giu",
);

/** Whether a text gives a figure, in digits or in words, as not exact: “about AWS” gives none. */
function isRough(text: string, language: Language): boolean {
  return [...text.matchAll(ABOUT)].some(([, next]) =>
    unbound(next, language, { carriers: [], nameCarriers: [], exempt: [] }).some(({ kind }) => kind === "unbound_figure"),
  );
}

/** The first word of a sentence, or of what follows a colon. */
const OPENER = /(?:^|[.!?:] )["„“«(]*([\p{L}\p{N}][\p{L}\p{N}.+#–-]*)/gu;
const OPENING_WORD = /(^|[.!?:] )["„“«(]*\p{L}[^\s]*/gmu;
const WORD = /[\p{L}\p{N}]\S*/gu;
const CAPITAL = /\p{Lu}/u;

function isHeld(word: string, texts: readonly string[], language: Language): boolean {
  const carriers = texts.map((text) => ({ text, language }));
  // A word is read as a name only inside a sentence.
  return unbound(`x ${word}`, language, { carriers, nameCarriers: [], exempt: [] }).length === 0;
}

/** The names that `known` writes inside a sentence, for a plain word may open one: „Produkcja”, „W”. */
export function namesInside(known: readonly string[]): string[] {
  return known.map((line) =>
    (line.replace(OPENING_WORD, "$1").match(WORD) ?? [])
      .filter((word) => CAPITAL.test(word))
      .map((word) => `x ${word}`)
      .join(" "),
  );
}

/** The names that open a sentence of a text, which `unbound` cannot tell from a plain word. */
export function openingNames(text: string, names: readonly string[], exempt: readonly string[]): string[] {
  return [...text.matchAll(OPENER)]
    .map(([, word]) => word.replace(/\.$/u, ""))
    .filter((word) => CAPITAL.test(word) && !exempt.includes(word.toLowerCase()) && isHeld(word, names, "pl"));
}

export interface RewordingContext {
  language: Language;
  /** Lower-case forms that are never read as an unknown name. */
  exempt: readonly string[];
  /** The approved lines and what the piece rests on: they tell which opening words are names. */
  known: readonly string[];
  /** Whether `after` may leave things out: then only what limits the things it keeps has to stay. */
  isShorter: boolean;
}

/** A shorter text that keeps this share of the words of a sentence still tells it. */
const STILL_TOLD = 1 / 3;

/** The sentences of a text whose things another text still speaks of. */
function stillTold(text: string, by: string): string {
  return sentencesIn(text)
    .map(({ start, end }) => text.slice(start, end))
    .filter((sentence) => comesFrom(sentence, by, STILL_TOLD))
    .join(" ");
}

/** Whether a text denies something, apart from saying that a thing has not started yet. */
function denies(text: string): boolean {
  return DENIAL.words.test(text.replace(NOT_LAUNCHED, " "));
}

const saysUnfinished = (text: string): boolean => BEFORE_LAUNCH.test(text) || TESTS_ALONE.test(text);

/** The word found and the few that follow it, so that the model sees which thing it lost. */
function around(text: string, words: RegExp): string {
  const at = words.exec(text)?.index ?? 0;
  return text.slice(at).trim().split(/\s+/).slice(0, 4).join(" ");
}

/** What `after` lost or gained against `before`, each told in a sentence for the model; nothing when both say the same. */
export function rewordingFindings(before: string, after: string, context: RewordingContext): string[] {
  const { language, exempt, known, isShorter } = context;
  const names = namesInside(known);
  const missing = (from: string, to: string): string[] => [
    ...unbound(from, language, { carriers: [{ text: to, language }], nameCarriers: [], exempt }).map(({ detail }) => detail),
    ...openingNames(from, names, exempt)
      .filter((word) => !isHeld(word, [to], language))
      .map((word) => `„${word}”`),
  ];
  const told = isShorter ? stillTold(before, after) : before;
  const findings = [
    ...(isShorter ? [] : missing(before, after)).map((each) => `left out: ${each}`),
    ...missing(after, before).map((each) => `added: ${each}`),
    ...NARROWINGS.filter(({ words }) => words.test(told) && !words.test(after)).map(
      ({ what, words }) => `it no longer says ${what}, as „${around(told, words)}” does`,
    ),
  ];
  if (denies(told) && !denies(after)) findings.push(`it no longer says ${DENIAL.what}: „${around(told, DENIAL.words)}”`);
  if (saysUnfinished(before) && !saysUnfinished(after)) findings.push("it no longer says that nobody real uses it yet");
  if (isRough(told, language) && !isRough(after, language)) {
    findings.push("it no longer says that the figure is not exact");
  }
  if (denies(after) && !denies(before)) {
    findings.push("it denies what the piece did not deny");
  }
  return findings;
}
