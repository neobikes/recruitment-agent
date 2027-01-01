import { restsOn } from "./quotes.ts";
import type { Language, Source, TalkProposal, TalkTexts } from "./types.ts";

// The days that are offered for a talk. Pure: the page works them out when it is read, a program gets them with its answer. A day is `YYYY-MM-DD`.

/** Free by the law, month and day. Easter Monday and Corpus Christi, which move, are not here. */
const FREE_DAYS: ReadonlySet<string> = new Set(
  "01-01 01-06 05-01 05-03 08-15 11-01 11-11 12-24 12-25 12-26".split(" "),
);
const DAY_MS = 86_400_000;
const OFFERED_DAYS = 3;

const dateOf = (day: string): Date => new Date(`${day}T00:00:00Z`);

function isWorkingDay(date: Date): boolean {
  const weekday = date.getUTCDay();
  return weekday !== 0 && weekday !== 6 && !FREE_DAYS.has(date.toISOString().slice(5, 10));
}

/** The first `count` working days after `today`. */
export function workingDaysAfter(today: string, count: number): string[] {
  const days: string[] = [];
  for (let at = dateOf(today).getTime() + DAY_MS; days.length < count; at += DAY_MS) {
    const date = new Date(at);
    if (isWorkingDay(date)) days.push(date.toISOString().slice(0, 10));
  }
  return days;
}

export function offeredDays(today: string): string[] {
  return workingDaysAfter(today, OFFERED_DAYS);
}

/** What a program is offered with an answer that rests on `sources`; null where the answer is not about a talk. */
export function talkProposal(
  sources: readonly Source[],
  { texts, email, language, today }: { texts: TalkTexts | null; email: string; language: Language; today: string },
): TalkProposal | null {
  if (texts === null || !restsOn(sources, texts.on)) return null;
  return { proposed_days: offeredDays(today), booked: false, email, note: texts.note[language] };
}

const FORMATS = {
  pl: {
    short: new Intl.DateTimeFormat("pl-PL", { timeZone: "UTC", weekday: "short", day: "numeric", month: "2-digit" }),
    long: new Intl.DateTimeFormat("pl-PL", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" }),
  },
  en: {
    short: new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }),
    long: new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" }),
  },
};

function partsOf(format: Intl.DateTimeFormat, day: string): Partial<Record<Intl.DateTimeFormatPartTypes, string>> {
  return Object.fromEntries(format.formatToParts(dateOf(day)).map(({ type, value }) => [type, value]));
}

/** On a button: „śr. 30.12”, “Wed 30 Dec”. */
export function shortDay(day: string, language: Language): string {
  const { weekday, day: number, month } = partsOf(FORMATS[language].short, day);
  return language === "pl" ? `${weekday} ${number}.${month}` : `${weekday} ${number} ${month}`;
}

/** In a mail: „środa, 30 grudnia 2026”, “Wednesday 30 December 2026”. */
export function longDay(day: string, language: Language): string {
  const { weekday, day: number, month, year } = partsOf(FORMATS[language].long, day);
  return `${weekday}${language === "pl" ? "," : ""} ${number} ${month} ${year}`;
}
