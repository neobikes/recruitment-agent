/**
 * The sentence of a notice: the first of its variants that `used` — the sentences of the conversation's earlier answers, oldest
 * first — does not hold, else the one after the variant used last.
 */
export function noticeText(variants: readonly string[], used: readonly string[]): string {
  if (variants.length === 0) throw new Error("a notice has no sentence");
  const fresh = variants.find((variant) => !used.includes(variant));
  if (fresh !== undefined) return fresh;
  const last = used.findLast((sentence) => variants.includes(sentence));
  return variants[(variants.findIndex((variant) => variant === last) + 1) % variants.length];
}
