// Where the sentences of a text stand. Pure.

/** A piece of a text, from the character `start` to the one before `end`. */
export interface Span {
  start: number;
  end: number;
}

/** What ends with a stop and goes on: „np.”, „art. 6”, “e.g.”, and „r.” after a year. */
const ABBREVIATION =
  "(?<![\\p{L}\\p{N}])(?:np|tzw|m\\.in|tj|ok|ul|al|godz|nr|str|art|ust|lit|pkt|[Dd]r|[Mm]gr|[Ii]nż|[Pp]rof|e\\.g|i\\.e|vs|[Mm]rs?|[Ss]t)|\\d r";
/** The end of a sentence inside a line, with the marks that close it, before what opens the next one. */
const SENTENCE_END = new RegExp(`(?<!${ABBREVIATION})[.!?…]+["”»)]* +(?=["„“«(]*[\\p{Lu}\\p{N}])`, "gu");

/** The sentences of a text, in their order, with no space at either end; a line of its own ends one too. */
export function sentencesIn(text: string): Span[] {
  const spans: Span[] = [];
  let from = 0;
  for (const line of text.split("\n")) {
    const ends = [...line.matchAll(SENTENCE_END)].map((match) => match.index + match[0].length);
    let start = 0;
    for (const end of [...ends, line.length]) {
      const piece = line.slice(start, end);
      const first = from + start + (piece.length - piece.trimStart().length);
      const last = from + start + piece.trimEnd().length;
      if (last > first) spans.push({ start: first, end: last });
      start = end;
    }
    from += line.length + 1;
  }
  return spans;
}
