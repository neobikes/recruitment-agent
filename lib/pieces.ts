import type { Answer, Ground, PartType, Source } from "./types.ts";
import { uiText } from "./ui-text.ts";

// The pieces of an answer: every text in it that a model wrote, so that it can be written in other words. Pure.

export interface Piece {
  kind: PartType;
  text: string;
  /** What a fact or an estimate rests on. */
  grounds: Ground[];
}

/** What a stored source rested on; one stored before the lines had an English has the Polish alone. */
function groundOf({ id, quote, original }: Source): Ground {
  return { fragment: id, pl: original ?? quote, en: original === undefined ? null : quote };
}

/** The marks of the pieces of the visitor's list that a text answers, which stay before it: „a) ”, „a) d) ”. */
const MARK = /^(?:\(?(?:\p{L}|\d{1,2})[.)] )+/u;
const SAYS_NO_INFORMATION = /informac|information/iu;

/**
 * Whether a gap is a sentence of the code, which stands in place of a text that was refused or never came, or tells what is
 * missing in the visitor's own word: „brak danych”.
 */
export function isOwnGap(text: string): boolean {
  return !SAYS_NO_INFORMATION.test(text) || [uiText.no_information, uiText.unconfirmed].some((sentence) => Object.values(sentence).includes(text));
}

/** The answer with `reword` of each of its pieces in the piece's place: the one order the pieces are read in. */
function reworded(answer: Answer, reword: (piece: Piece) => string): Omit<Answer, "text"> {
  const { text: _, ...rest } = answer;
  const { points, estimates, missing, order, sources, grounds, process } = answer;
  if (grounds === null || process !== null) return rest;

  const list = (kind: Piece["kind"], texts: readonly string[], rests: readonly number[][] = []): string[] =>
    texts.map((text, item) => {
      const mark = (order === null ? null : MARK.exec(text))?.[0] ?? "";
      const grounds = (rests[item] ?? []).map((at) => groundOf(sources[at]));
      return `${mark}${reword({ kind, text: text.slice(mark.length), grounds })}`;
    });

  return {
    ...rest,
    points: list("fact", points, grounds.points),
    estimates: list("estimate", estimates, grounds.estimates),
    // The code's own stay as they are.
    missing: missing.map((text) => (order !== null || isOwnGap(text) ? text : reword({ kind: "gap", text, grounds: [] }))),
  };
}

/**
 * Empty for an answer that holds the code's own sentences alone, for one stored before its `grounds` were kept and for one of
 * the process mode, which only earlier versions had.
 */
export function piecesOf(answer: Answer): Piece[] {
  const pieces: Piece[] = [];
  reworded(answer, (piece) => {
    pieces.push(piece);
    return piece.text;
  });
  return pieces;
}

/** The answer with `texts` in the place of its pieces, one for each and in their order. Its whole text is to be made anew. */
export function withTexts(answer: Answer, texts: readonly string[]): Omit<Answer, "text"> {
  const left = [...texts];
  const rewritten = reworded(answer, () => {
    const text = left.shift();
    if (text === undefined) throw new Error("there are fewer texts than pieces");
    return text;
  });
  if (left.length > 0) throw new Error("there are more texts than pieces");
  return rewritten;
}
