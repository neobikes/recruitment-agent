import { datesInWords } from "./speech.ts";
import type { Language } from "./types.ts";
import { folded, terms, wordsOf } from "./wording.ts";

// What the code puts right in a text of the model without asking again. Pure.

/** Without “since”, which in a gap mostly opens a time: “has lived in that town since 2015”. */
const REASON = new RegExp(`,? ${terms(...wordsOf("więc bo gdyż ponieważ so because"))} (.+)$`, "iu");
/** A second thing that a gap adds to the one that was asked. */
const SECOND = new RegExp(`,? ${terms(...wordsOf("ani oraz nor"), "or (?=whether)")} (.+)$`, "iu");
/** What a gap goes on to say after a colon. */
const REMARK = /: (.+)$/u;
const WORD = /[\p{L}\p{N}]+/gu;
/** Shorter words name nothing. */
const THING_MIN_CHARS = 4;
const STEM_CHARS = 5;

/** The beginnings of a text's longer words, which their other forms share. */
export function stemsOf(text: string): string[] {
  return (text.match(WORD) ?? [])
    .filter((word) => word.length >= THING_MIN_CHARS || /\p{Lu}|\p{N}/u.test(word))
    .map((word) => folded(word).slice(0, STEM_CHARS));
}

/** Whether at least a `share` of the longer words of `text` stand in `source`, in any form. */
export function comesFrom(text: string, source: string, share = 1 / 2): boolean {
  const stems = stemsOf(text);
  const held = new Set(stemsOf(source));
  return stems.length > 0 && stems.filter((stem) => held.has(stem)).length >= stems.length * share;
}

/** The dates of a text in words and no empty line, space or bracket left over. */
export function mended(text: string, language: Language): string {
  return datesInWords(text.normalize("NFC"), language)
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]*\n\s*/g, "\n")
    .replace(/ {2,}/g, " ")
    .replace(/ ?\( ?\)/g, "")
    .trim();
}

/**
 * A gap without a reason or a second thing of the model's own. What the visitor said stays: „czy odeszła, bo było jej za
 * daleko” asks for the reason, and without it the gap would deny what is known.
 */
export function mendedGap(gap: string, question: string): string {
  return [REASON, SECOND, REMARK].reduce((text, pattern) => {
    const match = pattern.exec(text);
    const added = match?.[1];
    if (match === null || added === undefined || comesFrom(added, question)) return text;
    return `${text.slice(0, match.index).replace(/[\s,;:]+$/u, "")}.`;
  }, gap);
}
