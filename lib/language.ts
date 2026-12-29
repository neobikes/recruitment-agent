import type { Language, LanguageReading, PerLanguage } from "./types.ts";
import { folded, terms } from "./wording.ts";

// Which language a text is in, read from its commonest function words and its Polish letters, and which one a note asks
// for. Pure.

const POLISH_WORDS = `nie się na w z ze że żeby jest są być był była było będzie jak jaki jaka jakie co czego czym czy kto
kim kogo gdzie kiedy ile dlaczego który która które ale albo lub oraz od po za dla przez przed przy bez nad u o ta
te tego tej tym tych jego jej ich mu ma mam może można tylko też już tak a i to do on my we by no was`;

const ENGLISH_WORDS = `the of and in is are be been were for with from at as or if but not it its this that these those what
who where when why how which does did has have had can could would should will he she his her him they their them you your me
an any about than there some a i to do on my we by no was`;

function wordsIn(list: string): string[] {
  return list.split(/\s+/);
}

/** The words of `list` that `other` does not hold: „to”, „a” or „on” tell nothing. */
function only(list: string, other: string): ReadonlySet<string> {
  const shared = new Set(wordsIn(other));
  return new Set(wordsIn(list).filter((word) => !shared.has(word)));
}

const POLISH = only(POLISH_WORDS, ENGLISH_WORDS);
const ENGLISH = only(ENGLISH_WORDS, POLISH_WORDS);

/** Letters and digits, joined by hyphens or an apostrophe: „end-to-end” is one word. */
const WORD = /[\p{L}\p{M}\p{N}]+(?:[-\u2010\u2011'’][\p{L}\p{M}\p{N}]+)*/gu;
/** „doesn't” is read as „does”, „what's” as „what”. */
const CONTRACTION = /(?:n['’]t|['’]\p{L}+)$/u;
const INITIAL_UPPER = /^\p{Lu}/u;
const POLISH_LETTER = /[ąćęłńóśźż]/iu;
const LETTER = /\p{L}/gu;
const ENOUGH_LETTERS = 60;

/**
 * The language with at least one sign and at least twice as many as the other. A sign is a function word or, for Polish,
 * a word with a Polish letter; a capitalised word past the first one is likely a name and is no sign.
 */
export function languageOf(text: string): LanguageReading {
  let polish = 0;
  let english = 0;
  for (const [at, [written]] of [...text.normalize("NFC").matchAll(WORD)].entries()) {
    if (at > 0 && INITIAL_UPPER.test(written)) continue;
    const word = written.toLowerCase().replace(CONTRACTION, "");
    if (POLISH_LETTER.test(written) || POLISH.has(word)) polish += 1;
    else if (ENGLISH.has(word)) english += 1;
  }
  if (polish > 0 && polish >= 2 * english) return "pl";
  if (english > 0 && english >= 2 * polish) return "en";
  return "unknown";
}

/** What a page marks a text of a visitor with, for a screen reader: nothing where neither language is plain. */
export function spokenIn(text: string): Language | undefined {
  const language = languageOf(text);
  return language === "unknown" ? undefined : language;
}

/** Whether a text long enough to need one, 60 letters or more, holds no Polish letter at all. */
export function lacksPolishLetters(text: string): boolean {
  const composed = text.normalize("NFC");
  return (composed.match(LETTER)?.length ?? 0) >= ENOUGH_LETTERS && !POLISH_LETTER.test(composed);
}

/** Whether a text holds a word that `known` writes with Polish letters alone: „zespolu” where it has „zespołu”. */
export function holdsBareWord(text: string, known: readonly string[]): boolean {
  const wordsOf = (from: string): string[] => from.normalize("NFC").match(WORD) ?? [];
  const words = known.flatMap(wordsOf);
  const spelled = new Set(words.filter((word) => POLISH_LETTER.test(word)).map(folded));
  const bare = new Set(words.filter((word) => !POLISH_LETTER.test(word)).map(folded));
  return wordsOf(text).some(
    (word) => !POLISH_LETTER.test(word) && spelled.has(folded(word)) && !bare.has(folded(word)),
  );
}

const NAMED: PerLanguage<string> = {
  pl: "(?:po polsku|(?:w języku |język )?polski(?:m)?|(?:in )?polish)",
  en: "(?:po angielsku|(?:w języku |język )?angielski(?:m)?|(?:in )?english)",
};
const ALWAYS = "(?:(?:proszę|please|tylko|only|zawsze|always|teraz|now) )*";
const ASKS =
  "(?:odpowi(?:adaj|edz)(?:cie)?|(?:na)?pisz(?:cie)?|mów(?:cie)?|answer|reply|respond|write|speak|talk|use|switch to|" +
  "(?:chcę|poproszę|proszę o|i want|i'd like|give me) (?:odpowiedzi|odpowiedź|answers?|replies|an answer))";
/** Between the verb and the language: no thing of its own, for „pisz terminy techniczne po angielsku” asks for the terms. */
const FILLER = "(?: (?:do|mnie|mi|nam|tylko|zawsze|wszystko|only|always|everything|all|to|me|us|back|this|it|proszę|please))*";

/** A clause that is the language alone, „tylko po angielsku”, or that opens with asking for it. */
function askingFor(language: Language): RegExp {
  const alone = `${NAMED[language]}(?: (?:proszę|please|only|always|now))*$`;
  return new RegExp(`^${ALWAYS}(?:${alone}|${ASKS}${FILLER} ${NAMED[language]}(?!\\p{L}))`, "iu");
}

const ASKING_FOR: PerLanguage<RegExp> = { pl: askingFor("pl"), en: askingFor("en") };
/** „Ze znajomością angielskiego” speaks of it and asks for nothing. */
const SPEAKS_OF_ONE = new RegExp(`(?<!\\p{L})(?:${NAMED.pl}|${NAMED.en}|polskiego|angielskiego)(?!\\p{L})`, "iu");
const DENIES = new RegExp(terms("nie", "not", "never", "\\p{L}+n't"), "iu");
const CLAUSE_BREAK = /[.,;:!?\n]+| (?:i|and|ale|but) /iu;

/**
 * The language a note asks the answers in; „unknown” when it only speaks of one, „szukam kogoś, kto mówi po angielsku” or
 * “I don't speak Polish”, for then either may be right; null when it speaks of none.
 */
export function languageAsked(note: string): LanguageReading | null {
  const clauses = note
    .normalize("NFC")
    .replace(/’/g, "'")
    .split(CLAUSE_BREAK)
    .map((clause) => clause.trim());
  const asking = clauses.filter((clause) => !DENIES.test(clause));
  const asked = (["pl", "en"] as const).filter((language) => asking.some((clause) => ASKING_FOR[language].test(clause)));
  if (asked.length === 1) return asked[0];
  return clauses.some((clause) => SPEAKS_OF_ONE.test(clause)) ? "unknown" : null;
}
