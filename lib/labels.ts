// The marks a visitor gives the pieces of a message: „a) … b) …”, “1. … 2. …”. Pure.

/** A marked piece of a message: its mark and where the piece stands, the mark included. */
export interface Labelled {
  label: string;
  start: number;
  end: number;
}

/** The letter or the number of a mark is captured. */
const MARK = /(?<=^|[\s(:;,])(?:\(?([a-z])\)|\(?([1-9]\d?)[.)])(?=\s)/giu;
/** One mark alone is no list. */
const MIN_MARKS = 2;

/** Whether a number with a full stop is an ordinal of its sentence, „studia 1. i 2. stopnia”, and opens no list. */
function isOrdinal(message: string, { 0: mark, index }: RegExpExecArray): boolean {
  const isInside = /[\p{L}\p{N}] +$/u.test(message.slice(0, index));
  return mark.endsWith(".") && isInside && !/^\s+["„“(]*\p{Lu}/u.test(message.slice(index + mark.length));
}

/** The marked pieces of a message whose marks follow each other from the first, „a” or “1”; none where they do not. */
export function labelledIn(message: string): Labelled[] {
  const found = [...message.matchAll(MARK)];
  const lettered = found.flatMap((mark) => (mark[1] ? [{ mark, place: mark[1].toLowerCase().charCodeAt(0) - "a".charCodeAt(0) }] : []));
  const numbered = found.flatMap((mark) => (mark[2] ? [{ mark, place: Number(mark[2]) - 1 }] : []));
  for (const marks of [lettered, numbered]) {
    const listed = marks.reduce<RegExpExecArray[]>((list, { mark, place }) => (place === list.length ? [...list, mark] : list), []);
    if (listed.length < MIN_MARKS || isOrdinal(message, listed[0])) continue;
    return listed.map((mark, at) => ({
      label: mark[0],
      start: mark.index,
      end: listed[at + 1]?.index ?? message.length,
    }));
  }
  return [];
}
