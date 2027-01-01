import { groundOf } from "./lines.ts";
import type { ApprovedLine, Fragment, JobAd, Language, Requirement, RequirementState } from "./types.ts";

// The company's job ad beside the candidate: the approved lines made of its requirements, and what the page shows. Pure.

/** The requirements as lines of the approved text, in the order of the ad. */
export function requirementLines({ fragment, requirements, opens, states }: JobAd): ApprovedLine[] {
  return requirements.map(({ group, state, words, says }, at) => {
    const line = (language: Language): string => {
      const asked = words[language].replaceAll("\u00a0", " ").replace(/\.$/, "");
      return [opens[group][language].replace("{words}", () => asked), states[state][language], says[language]].join(" ");
    };
    return { id: `${fragment}.${at + 1}`, pl: line("pl"), en: line("en"), when: "asked" };
  });
}

/** The approved lines with these ids, in one language. */
export function quotesOf(fragments: readonly Fragment[], ids: readonly string[], language: Language): string[] {
  return ids.map((id) => {
    const ground = groundOf(fragments, id);
    const quote = ground?.[language];
    if (quote === undefined || quote === null) throw new Error(`no line ${id}`);
    return quote;
  });
}

const STATES: readonly RequirementState[] = ["yes", "partly", "no", "yours"];

/** The requirements of each state that has one, with their places in the ad. */
export function byState(requirements: readonly Requirement[]): { state: RequirementState; places: number[] }[] {
  const placesOf = (state: RequirementState): number[] => requirements.flatMap((each, at) => (each.state === state ? [at] : []));
  return STATES.map((state) => ({ state, places: placesOf(state) })).filter(({ places }) => places.length > 0);
}
