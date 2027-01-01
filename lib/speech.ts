import { type Span, sentencesIn } from "./sentences.ts";
import type { Answer, ChatTexts, Language, PerLanguage } from "./types.ts";
import { uiText } from "./ui-text.ts";

// What is said of an answer read aloud, and with which voice of the browser. Pure.

/** Some of the browsers' voices stop after about 14 seconds without a word of it; a piece this long takes 11. */
export const SPOKEN_MAX_CHARS = 150;

type Case = "nominative" | "genitive" | "locative" | "instrumental";

function polishMonth(nominative: string, genitive: string, locative: string, instrumental: string): Record<Case, string> {
  return { nominative, genitive, locative, instrumental };
}

const POLISH_MONTHS = [
  polishMonth("styczeń", "stycznia", "styczniu", "styczniem"),
  polishMonth("luty", "lutego", "lutym", "lutym"),
  polishMonth("marzec", "marca", "marcu", "marcem"),
  polishMonth("kwiecień", "kwietnia", "kwietniu", "kwietniem"),
  polishMonth("maj", "maja", "maju", "majem"),
  polishMonth("czerwiec", "czerwca", "czerwcu", "czerwcem"),
  polishMonth("lipiec", "lipca", "lipcu", "lipcem"),
  polishMonth("sierpień", "sierpnia", "sierpniu", "sierpniem"),
  polishMonth("wrzesień", "września", "wrześniu", "wrześniem"),
  polishMonth("październik", "października", "październiku", "październikiem"),
  polishMonth("listopad", "listopada", "listopadzie", "listopadem"),
  polishMonth("grudzień", "grudnia", "grudniu", "grudniem"),
];
const ENGLISH_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** The case of a month after a word; after any other it stands in the nominative. „a” closes „między … a …”. */
const CASE_AFTER = new Map<string, Case>([
  ...["od", "do", "z", "ze", "sprzed", "około", "koło", "początku", "końca", "końcu", "połowie"].map(
    (word): [string, Case] => [word, "genitive"],
  ),
  ...["w", "we", "po", "o"].map((word): [string, Case] => [word, "locative"]),
  ...["przed", "między", "a"].map((word): [string, Case] => [word, "instrumental"]),
]);

/** How dates are said; a month is the number written, „02” or „2”, and `before` the word that stands in front of it. */
interface Dates {
  day: (day: string, month: string, year: string) => string;
  month: (before: string, month: string, year: string) => string;
  /** The months of one year, with the word in front of them. */
  months: (before: string, first: string, last: string, year: string) => string;
}

const at = <T>(months: readonly T[], month: string): T => months[Number(month) - 1];

const DATES: PerLanguage<Dates> = {
  pl: {
    day: (day, month, year) => `${Number(day)} ${at(POLISH_MONTHS, month).genitive} ${year}`,
    month: (before, month, year) =>
      `${at(POLISH_MONTHS, month)[CASE_AFTER.get(before.toLowerCase()) ?? "nominative"]} ${year}`,
    months: (before, first, last, year) => {
      const opening = /^w$/i.test(before) ? `${before} okresie od` : `${before} od`;
      return `${opening} ${at(POLISH_MONTHS, first).genitive} do ${at(POLISH_MONTHS, last).genitive} ${year}`;
    },
  },
  en: {
    day: (day, month, year) => `${Number(day)} ${at(ENGLISH_MONTHS, month)} ${year}`,
    month: (_, month, year) => `${at(ENGLISH_MONTHS, month)} ${year}`,
    months: (before, first, last, year) => {
      const opening = before === "In" ? "From" : before === "in" ? "from" : before;
      return `${opening} ${at(ENGLISH_MONTHS, first)} to ${at(ENGLISH_MONTHS, last)} ${year}`;
    },
  },
};

const MONTH = "(0[1-9]|1[0-2])";
const YEAR = "(\\d{4})(?!\\d)";
const BEFORE = "(?:(\\p{L}+) )?(?<![\\d.,-])";
const DAY = new RegExp(`(?<![\\d.,-])(0?[1-9]|[12]\\d|3[01])\\.${MONTH}\\.${YEAR}`, "gu");
const MONTHS_OF_YEAR = new RegExp(`${BEFORE}${MONTH} ?[–-] ?${MONTH}\\.${YEAR}`, "gu");
const MONTH_OF_YEAR = new RegExp(`${BEFORE}${MONTH}\\.${YEAR}`, "gu");

const ADDRESS = /\bhttps?:\/\/\S*[^\s.,;:!?)\]”"]/gu;
const RANGE = /(?<![\d.,-])(\d+(?:,\d+)?) ?[–-] ?(\d+(?:,\d+)?)(?![\d-])/gu;
const THOUSANDS = /(?<![\p{L}\d.,])\d{1,3}(?: \d{3})+(?!\d)/gu;
const SLASH_AT_START = /(?<=^|[ (])\/(?=\p{L})/gu;
const SLASH_BETWEEN = / \/ |(?<=[\p{L}\p{N})])\/(?=\p{L})/gu;
const QUOTATION_MARKS = /["„”“«»]/gu;
/** Words in them are a direction to ElevenLabs' voice, and it does not say them. */
const SQUARE_BRACKETS = /[[\]]/gu;

const WORDS: PerLanguage<{ and: string; to: string; link: string }> = {
  pl: { and: "i", to: "do", link: "link" },
  en: { and: "and", to: "to", link: "link" },
};
/** Names whose dot a voice takes for the end of a sentence. */
const NAMES: readonly [string, string][] = [
  ["Next.js", "Next JS"],
  ["Make.com", "Make com"],
];

/** A text with the months of its dates in words: „od 06.2024” is „od czerwca 2024”. `after` follows each year. */
export function datesInWords(text: string, language: Language, after = ""): string {
  const { day, month, months } = DATES[language];
  return text
    .replace(DAY, (_, d: string, m: string, year: string) => `${day(d, m, year)}${after}`)
    .replace(MONTHS_OF_YEAR, (_, before: string | undefined, first: string, last: string, year: string) =>
      `${months(before ?? "", first, last, year).trim()}${after}`,
    )
    .replace(MONTH_OF_YEAR, (_, before: string | undefined, m: string, year: string) =>
      `${before ?? ""} ${month(before ?? "", m, year)}${after}`.trim(),
    );
}

/** After the year of a date in digits, which a voice would leave bare. */
const YEAR_WORD: PerLanguage<string> = { pl: " roku", en: "" };

/** A text as it is said: what a voice would misread is written in words. */
function spoken(text: string, language: Language): string {
  const { and, to, link } = WORDS[language];
  const plain = text.normalize("NFC").replace(/\s+/gu, " ").replace(ADDRESS, link);
  const written = datesInWords(plain, language, YEAR_WORD[language])
    .replace(RANGE, `$1 ${to} $2`)
    .replace(THOUSANDS, (figure) => figure.replaceAll(" ", ""))
    .replace(SLASH_AT_START, "")
    .replace(SLASH_BETWEEN, ", ")
    .replace(QUOTATION_MARKS, "")
    .replace(SQUARE_BRACKETS, "")
    .replace(/ ?& ?/gu, ` ${and} `);
  return NAMES.reduce((said, [name, asSaid]) => said.replaceAll(name, asSaid), written).trim();
}

/** Where the first piece of a text that is too long ends: after a sentence, else after a comma, else after a word. */
function endOfPiece(text: string): number {
  const start = text.slice(0, SPOKEN_MAX_CHARS + 1);
  for (const marks of [".!?…", ",;:"]) {
    const last = Math.max(...[...marks].map((mark) => start.lastIndexOf(`${mark} `)));
    if (last !== -1) return last + 1;
  }
  const space = start.lastIndexOf(" ");
  return space === -1 ? SPOKEN_MAX_CHARS : space;
}

/** What is said in pieces that a voice of the browser reads to their end. */
export function voicePiecesOf(text: string): string[] {
  const pieces: string[] = [];
  let rest = text;
  while (rest.length > SPOKEN_MAX_CHARS) {
    const end = endOfPiece(rest);
    pieces.push(rest.slice(0, end));
    rest = rest.slice(end).trimStart();
  }
  return rest === "" ? pieces : [...pieces, rest];
}

/** A sentence, or its label, on the screen: the paragraph that `AnswerText` marks with the name `part`, and where in its text. */
export interface Place extends Span {
  part: string;
}

/** One sentence of an answer as it is read. */
export interface Sentence {
  said: string;
  /** What is marked while it is said: its label, where it opens a text that has one, and itself. */
  places: Place[];
}

/** The paragraphs of an answer that are read, by the name each carries on the screen. */
export const partName = (
  kind: "opening" | "points" | "estimates" | "missing" | "notices" | "question_back",
  index: number | "label",
) =>
  `${kind}-${index}`;
/** The one paragraph of an answer of the process mode. */
export const WHOLE_TEXT = "text";

/**
 * An answer as it is read: in the order of the screen, each label before its text, with no quote, source or link. One of the
 * process mode, which only earlier versions had, is read from its whole text.
 */
export function readingOf(answer: Answer, texts: Pick<ChatTexts, "estimate_label">): Sentence[] {
  const { language, opening, points, estimates, missing, notices, question_back, order, process, text } = answer;
  const sentences: Sentence[] = [];
  const read = (part: string, written: string, label?: { part: string; text: string; start: number }) => {
    for (const [at, span] of sentencesIn(written).entries()) {
      const said = spoken(written.slice(span.start, span.end), language);
      if (said === "") continue;
      const place: Place = { part, ...span };
      if (at > 0 || label === undefined) sentences.push({ said, places: [place] });
      else {
        const labelPlace: Place = { part: label.part, start: label.start, end: label.start + label.text.length };
        sentences.push({ said: `${spoken(label.text, language)}: ${said}`, places: [labelPlace, place] });
      }
    }
  };
  if (process !== null) {
    read(WHOLE_TEXT, text);
    return sentences;
  }
  opening.forEach((sentence, index) => read(partName("opening", index), sentence));
  const estimateLabel = { part: partName("estimates", "label"), text: texts.estimate_label[language], start: 0 };
  const missingLabel = { part: partName("missing", "label"), text: uiText.missing_heading[language], start: 0 };
  if (order === null) {
    points.forEach((point, index) => read(partName("points", index), point));
    estimates.forEach((estimate, index) => read(partName("estimates", index), estimate, estimateLabel));
    missing.forEach((gap, index) => read(partName("missing", index), gap, index === 0 ? missingLabel : undefined));
  } else {
    for (const { kind, index } of order) {
      const [part, written] = [partName(kind, index), answer[kind][index]];
      // In a list the label stands after its text, in brackets.
      const label = { part, text: estimateLabel.text, start: written.length + " (".length };
      read(part, written, kind === "estimates" ? label : undefined);
    }
  }
  notices.forEach((notice, index) => read(partName("notices", index), notice));
  if (question_back !== null) read(partName("question_back", 0), question_back);
  return sentences;
}

// The voice.

type VoiceName = Pick<SpeechSynthesisVoice, "name" | "lang">;

/** Apple's voices made for fun, among the first of its English ones. */
const NOVELTY = new Set([
  "Albert",
  "Bad News",
  "Bahh",
  "Bells",
  "Boing",
  "Bubbles",
  "Cellos",
  "Good News",
  "Jester",
  "Organ",
  "Superstar",
  "Trinoids",
  "Whisper",
  "Wobble",
  "Zarvox",
]);
/** What the names of the better voices hold, the best first. */
const BETTER: readonly RegExp[] = [/\(Natural\)/, /\bOnline\b/, /\bGoogle\b/, /\((?:Enhanced|Premium)\)/];

/** The best of the browser's voices for a language, and of equal ones the first; null when there is none. */
export function chooseVoice<Voice extends VoiceName>(voices: readonly Voice[], language: Language): Voice | null {
  const fitting = voices.filter(
    ({ name, lang }) => lang.toLowerCase().split(/[-_]/)[0] === language && !NOVELTY.has(name),
  );
  for (const mark of BETTER) {
    const better = fitting.find(({ name }) => mark.test(name));
    if (better !== undefined) return better;
  }
  return fitting[0] ?? null;
}

/** Whether the browser lists its voices and none of them speaks the language: an empty list may only not be there yet. */
export function lacksVoice(voices: readonly VoiceName[], language: Language): boolean {
  return voices.length > 0 && chooseVoice(voices, language) === null;
}
