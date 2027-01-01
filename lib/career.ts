import { warsawDay } from "./limits.ts";
import type { CareerEntry, CareerSpan } from "./types.ts";

// The scale of years on which the page of the job ad draws a career. Pure.

/** A bar on the scale of a career, in percent of its width. */
export interface Bar {
  x: number;
  width: number;
  isOutlined: boolean;
}

export interface CareerScale {
  /** Every fifth year, with its place in percent. */
  ticks: { year: number; x: number }[];
  /** Of each entry. */
  bars: Bar[][];
}

const TICK_YEARS = 5;
/** What has just begun is still seen. */
const MIN_WIDTH = 1;

/** A moment as a number of years; a year alone stands for its beginning. */
function yearsOf(moment: string): number {
  const [year, month = 1, day = 1] = moment.split("-").map(Number);
  return year + (month - 1) / 12 + (day - 1) / 365;
}

/** One scale for all entries, from the first year among them to today. */
export function careerScale(entries: readonly Pick<CareerEntry, "spans">[], now: Date): CareerScale {
  const end = yearsOf(warsawDay(now));
  const start = Math.floor(Math.min(...entries.flatMap(({ spans }) => spans.map(({ from }) => yearsOf(from)))));
  const placeOf = (years: number): number => ((years - start) / (end - start)) * 100;
  const barOf = ({ from, to, isOutlined }: CareerSpan): Bar => {
    const right = to === null ? 100 : placeOf(yearsOf(to));
    const width = Math.max(MIN_WIDTH, right - placeOf(yearsOf(from)));
    return { x: right - width, width, isOutlined: isOutlined ?? false };
  };
  const first = Math.ceil(start / TICK_YEARS) * TICK_YEARS;
  const count = Math.floor((end - first) / TICK_YEARS) + 1;
  return {
    ticks: Array.from({ length: count }, (_, at) => first + at * TICK_YEARS).map((year) => ({ year, x: placeOf(year) })),
    bars: entries.map(({ spans }) => spans.map(barOf)),
  };
}
