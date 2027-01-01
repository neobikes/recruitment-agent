// Pure: the chat, a client component, reads a limit from here.

export const MINUTE_LIMIT = 30;
export const DAY_LIMIT = 100;
export const MESSAGE_MAX_CHARS = 2000;
/** From this length on the chat shows how long a question is. */
export const MESSAGE_COUNT_FROM = 1800;
/** Of the visitor's note. */
export const MIND_MAX_CHARS = 300;
/** Of what a visitor says was wrong with an answer. */
export const COMMENT_MAX_CHARS = 500;
export const CONVERSATION_MAX_TURNS = 20;
/** 30 days. */
export const CONVERSATION_TTL_S = 2_592_000;

const WARSAW_PARTS = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Warsaw",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function warsawWallClock(now: Date): { day: string; secondsOfDay: number } {
  const parts: Record<string, string> = {};
  for (const part of WARSAW_PARTS.formatToParts(now)) parts[part.type] = part.value;
  const secondsOfDay = Number(parts.hour) * 3600 + Number(parts.minute) * 60 + Number(parts.second);
  return { day: `${parts.year}-${parts.month}-${parts.day}`, secondsOfDay };
}

/** The calendar day, `YYYY-MM-DD`, on the clock in Warsaw. */
export function warsawDay(now: Date): string {
  return warsawWallClock(now).day;
}

/** Whole seconds from `now` to the next midnight in Warsaw, at least 1. */
export function secondsToWarsawMidnight(now: Date): number {
  return Math.max(1, 86400 - warsawWallClock(now).secondsOfDay);
}

/** The length of a question, a note or a comment in code points, after trimming. */
export function messageLength(message: string): number {
  return [...message.trim()].length;
}

/** The calendar month, `YYYY-MM`, in UTC. */
export function utcMonth(now: Date): string {
  return now.toISOString().slice(0, 7);
}
