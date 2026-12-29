import type { Answer } from "./types.ts";

/**
 * The indices of an answer's `sources` in the order the screen first shows them, the facts before the estimates; the place
 * in it, from 1, is the number of a quote. The model may have written an estimate first. Pure.
 */
export function quoteOrder({ sources, grounds }: Pick<Answer, "sources" | "grounds">): number[] {
  const shown = grounds === null ? [] : [...grounds.points, ...grounds.estimates].flat();
  return [...new Set([...shown, ...sources.keys()])];
}
