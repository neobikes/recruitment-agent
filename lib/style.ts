import type { Style, StyleKey } from "./types.ts";

// The style of an answer: its form alone. Facts and quotes stay the same in every style. Pure.

/** The switch off. */
export const PLAIN: Style = { concise: false, friendly: false };

/** The style of an answer that is asked for now. */
export function askedStyle(concise: boolean): Style {
  return { concise, friendly: false };
}

export function styleKey({ concise, friendly }: Style): StyleKey {
  if (concise && friendly) return "both";
  if (concise) return "concise";
  return friendly ? "friendly" : "plain";
}

export function isStyled({ concise, friendly }: Style): boolean {
  return concise || friendly;
}

export function isSameStyle(a: Style, b: Style): boolean {
  return a.concise === b.concise && a.friendly === b.friendly;
}
