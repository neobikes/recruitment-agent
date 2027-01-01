import type { Answer, NamedLines, Source } from "./types.ts";

/**
 * The indices of an answer's `sources` in the order the screen first shows them, the facts before the estimates unless the
 * answer has an order of its own; the place in it, from 1, is the number of a quote. The model may have written an estimate
 * first. Pure.
 */
export function quoteOrder({ sources, grounds, order }: Pick<Answer, "sources" | "grounds" | "order">): number[] {
  const inOrder = order?.map(({ kind, index }) => (kind === "missing" ? [] : (grounds?.[kind][index] ?? []))) ?? null;
  const shown = grounds === null ? [] : (inOrder ?? [...grounds.points, ...grounds.estimates]).flat();
  return [...new Set([...shown, ...sources.keys()])];
}

/** Whether an answer with these sources rests on one of the lines. */
export function restsOn(sources: readonly Source[], { fragment, includes }: NamedLines): boolean {
  return sources.some(({ id, quote, original = quote }) => id === fragment && original.includes(includes));
}
