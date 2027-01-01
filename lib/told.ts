// Whether a text repeats what the operator told the model: eight words in a row of it, in whichever letters and marks.
// Pure. What stands in quotation marks or in brackets is there to be used, so it is no part of what may not be repeated.

import { instructions } from "./instructions.ts";
import { mannerTexts } from "./manner.ts";
import type { Candidate, Profile } from "./types.ts";
import { END, literal, START } from "./wording.ts";

const RUN = 8;
const TO_USE = /„[^”]*”|“[^”]*”|"[^"]*"|\([^)]*\)/gu;
const WORD = /[\p{L}\p{M}\p{N}]+/gu;

function runsOf(text: string): string[] {
  const words = text.normalize("NFC").toLowerCase().match(WORD) ?? [];
  return words.slice(RUN - 1).map((_, at) => words.slice(at, at + RUN).join(" "));
}

/** The first words of `text` that stand in a row in one of `told`, or null. */
function copiedFrom(told: readonly string[]): (text: string) => string | null {
  const runs = new Set(told.flatMap((each) => each.replace(TO_USE, "\n").split("\n")).flatMap(runsOf));
  return (text) => runsOf(text).find((run) => runs.has(run)) ?? null;
}

const known = new WeakMap<Profile, (text: string) => string | null>();

/**
 * Finds the first eight words in a row of a text that are the operator's own in any style, or null. The profile's names end
 * a run, for “I am the AI assistant of …, a candidate for the role of … at …” is a right answer.
 */
export function copiedInstruction({ profile, topics, jobAd }: Pick<Candidate, "profile" | "topics" | "jobAd">): (text: string) => string | null {
  const ready = known.get(profile);
  if (ready !== undefined) return ready;
  const { name, role, company } = profile;
  const [first] = name.split(" ");
  const names = new RegExp(`${START}(?:${[name, first, role, company].map(literal).join("|")})${END}`, "gu");
  const told = [
    instructions({ profile, topics, jobAd }),
    ...mannerTexts(profile),
  ];
  const find = copiedFrom(told.map((text) => text.replace(names, "\n")));
  known.set(profile, find);
  return find;
}
