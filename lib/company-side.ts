import { languageOf } from "./language.ts";
import { sentencesIn } from "./sentences.ts";
import type { Ground, Profile } from "./types.ts";
import { terms } from "./wording.ts";

// A line that sets a project of the company beside the candidate's work has two sides, and the company's proves nothing about
// the candidate: „na systemie Ady pracuje kilkanaście firm” is not carried by how many work on theirs. Pure.

/** The ground without the sentences that tell of the company. */
export function ownSide({ pl, en, ...rest }: Ground, { companySide }: Profile): Ground {
  const own = (line: string): string =>
    sentencesIn(line)
      .map(({ start, end }) => line.slice(start, end))
      .filter((sentence) => !companySide.opens.some((opening) => sentence.startsWith(opening)))
      .join(" ");
  return { ...rest, pl: own(pl), en: en === null ? null : own(en) };
}

const YOURS = terms("u (?:was|państwa)", "wasz-", "państwa", "your-", "you", "their", "ich");

/** The sentences of a text that name the candidate and nothing of the company's: they rest on the candidate's side alone. */
export function sentencesOfCandidate(text: string, { nameForms, companyForms, companySide, pronoun }: Profile): string[] {
  const polish = pronoun.en === "she" ? ["jej", "ona"] : ["jego", "on"];
  const english = pronoun.en === "she" ? ["her", "she"] : ["his", "he"];
  // „On” is a word of both languages.
  const his = languageOf(text) === "en" ? english : [...polish, ...english];
  const ofCandidate = new RegExp(terms(...nameForms, ...nameForms.map((form) => `${form}'s`), ...his), "iu");
  const ofCompany = new RegExp(`${terms(...companyForms, ...companySide.names)}|${YOURS}`, "iu");
  return sentencesIn(text)
    .map(({ start, end }) => text.slice(start, end))
    .filter((sentence) => ofCandidate.test(sentence) && !ofCompany.test(sentence));
}
