import { standsIn } from "./draft.ts";
import { labelledIn } from "./labels.ts";
import { sentencesIn } from "./sentences.ts";
import { type Ask, type Reply, TOLD_KINDS } from "./types.ts";

// Whether every piece of a message is listed in the reply and has its answer. Pure.

/** The marked pieces and the questions of a message that no ask of the reply speaks of. */
export function unlistedIn(question: string, asks: readonly Ask[]): string[] {
  const listed = labelledIn(question);
  if (listed.length > 0) {
    return listed
      .filter(({ label }) => !asks.some((ask) => ask.label === label))
      .map(({ start, end }) => question.slice(start, end).trim());
  }
  return sentencesIn(question)
    .map(({ start, end }) => question.slice(start, end))
    .filter((sentence) => sentence.endsWith("?"))
    .filter((sentence) => !asks.some(({ words }) => standsIn(words, sentence) || standsIn(sentence, words)));
}

/** The indices of the asks that have neither a part, nor a sentence of the code, nor a link, nor a question back. */
export function unansweredIn({ asks, parts, questionBack, links }: Omit<Reply, "language">): number[] {
  return [...asks.keys()].filter((at) => {
    const { kind } = asks[at];
    if ((TOLD_KINDS as readonly string[]).includes(kind) || parts.some(({ answers }) => answers.includes(at))) return false;
    if (kind === "traits") return false;
    if (kind === "send") return links.length === 0;
    return !(questionBack !== null && (kind === "unclear" || kind === "ask_me"));
  });
}
