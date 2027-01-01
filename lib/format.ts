import type { Language } from "./types.ts";

// How a date, a number and a cost stand on a page and in a mail, by the clock in Warsaw. Pure.

const DATE_FORMATS: Record<Language, Intl.DateTimeFormat> = {
  pl: new Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", day: "2-digit", month: "2-digit" }),
  en: new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Warsaw", day: "numeric", month: "short" }),
};
const YEAR_FORMATS: Record<Language, Intl.DateTimeFormat> = {
  pl: new Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", day: "2-digit", month: "2-digit", year: "numeric" }),
  en: new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Warsaw", day: "numeric", month: "short", year: "numeric" }),
};
const TIME_FORMAT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Warsaw",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const COUNT_FORMATS: Record<Language, Intl.NumberFormat> = {
  // Polish leaves four digits ungrouped by itself.
  pl: new Intl.NumberFormat("pl-PL", { useGrouping: "always" }),
  en: new Intl.NumberFormat("en-GB", { useGrouping: "always" }),
};

/** The day, as `14.03` or `14 Mar`. */
export function formatDay(iso: string, language: Language): string {
  return DATE_FORMATS[language].format(new Date(iso));
}

/** The time, as `10:05`. */
export function formatTime(iso: string): string {
  return TIME_FORMAT.format(new Date(iso));
}

/** The day with its year, as `05.04.2024` or `5 Apr 2024`. */
export function formatDate(iso: string, language: Language): string {
  return YEAR_FORMATS[language].format(new Date(iso));
}

export function formatMoment(iso: string, language: Language): string {
  return `${formatDay(iso, language)} ${formatTime(iso)}`;
}

/** A whole number, as `1 850` or `1,850`. */
export function formatCount(count: number, language: Language): string {
  return COUNT_FORMATS[language].format(count);
}

/** How long an answer took, as `4,1 s` or `4.1 s`. */
export function formatSeconds(seconds: number, language: Language): string {
  const shown = seconds.toFixed(1);
  return `${language === "pl" ? shown.replace(".", ",") : shown} s`;
}

export function formatUsd(microUsd: number, digits: number, language: Language): string {
  const amount = (microUsd / 1_000_000).toFixed(digits);
  return `${language === "pl" ? amount.replace(".", ",") : amount} USD`;
}
