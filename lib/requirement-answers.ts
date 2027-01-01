import { groundOf } from "./lines.ts";
import type { Piece } from "./pieces.ts";
import { requirementLines } from "./requirements.ts";
import { sentencesIn } from "./sentences.ts";
import type { Candidate, Ground, Profile, ReplyPart, Requirement, RequirementState } from "./types.ts";
import { terms, wordsOf } from "./wording.ts";

// What an answer makes of the approved line of a requirement: it tells the state that stands there, and shows the lines that
// prove it. Pure.

/** The requirement whose line this is; undefined for any other line. */
export function requirementOf({ fragment, pl }: Pick<Ground, "fragment" | "pl">, { jobAd }: Pick<Candidate, "jobAd">): Requirement | undefined {
  if (jobAd === null || fragment !== jobAd.fragment) return undefined;
  const at = requirementLines(jobAd).findIndex((line) => line.pl === pl);
  return jobAd.requirements[at];
}

/** „Po ocenie firmy” leaves nothing to anybody. */
const LEFT_TO_THEM = new RegExp(
  terms(
    ...wordsOf("oceń(?:cie)? ocenicie ocenisz ocenić ocenę judge judgement"),
    "do (?:waszej |twojej )?oceny",
    "(?:waszej|twojej) ocenie",
    "(?:up|leaves? (?:it|this|that)) to you",
    "yours? to decide",
  ),
  "iu",
);
const PARTLY = new RegExp(terms("częściow-", "po części", "w części", "nie w pełni", "partly", "partially", "in part", "not (?:fully|entirely)"), "iu");
const NOT_MET = new RegExp(terms("nie spełnia-", "(?:doesn['’]t|does not) meet"), "iu");
const MET = new RegExp(terms("spełnia-", "meets?"), "iu");
/** „Nie” and “No” as an answer, not as the denial of a verb: „Nie oceniam tego”. */
const opens = (words: string): RegExp => new RegExp(`^(?:${words})(?=[.,:;!]| ?[–—]| - |$)`, "iu");
const YES = opens("tak|yes");
const NO = opens("(?:zawodowo )?nie|no|not professionally");
/** What the visitor or the ad says, repeated: „między „spełnia” a „spełnia częściowo””. */
const QUOTED = /„[^”]*”|“[^”]*”/gu;

/** The states that a text tells in its first sentence, or in the next where that one only repeats the ad. */
function statesIn(text: string, { companySide }: Profile): Set<RequirementState> {
  const sentences = sentencesIn(text).map(({ start, end }) => text.slice(start, end));
  const first = sentences.find((sentence) => !companySide.opens.some((opening) => sentence.startsWith(opening))) ?? "";
  const said = first.replace(QUOTED, " ");
  const states = new Set<RequirementState>();
  if (LEFT_TO_THEM.test(said)) states.add("yours");
  // „Tak, ale częściowo” is partly.
  if (PARTLY.test(said)) return states.add("partly");
  const isNot = NOT_MET.test(said);
  if (NO.test(said) || isNot) states.add("no");
  // „Czy to spełnia, oceńcie sami” says neither.
  if (YES.test(said) || (MET.test(said) && !isNot && !LEFT_TO_THEM.test(said))) states.add("yes");
  return states;
}

/** States that a rewrite may leave out: the sentence that follows still affirms or denies. The other two are limits. */
const MAY_GO: ReadonlySet<RequirementState> = new Set(["yes", "no"]);

/**
 * What is wrong with a claim that rests on the lines of requirements: it is a fact, its requirements share one state, and its
 * first sentence gives the state that the candidate approved and no other. Null when nothing is.
 */
export function stateProblem(
  { type, text, grounds }: ReplyPart,
  candidate: Pick<Candidate, "jobAd" | "profile">,
  { isRewrite = false }: { isRewrite?: boolean } = {},
): string | null {
  const { jobAd, profile } = candidate;
  const states = new Set(grounds.flatMap((ground) => requirementOf(ground, candidate)?.state ?? []));
  if (jobAd === null || states.size === 0) return null;
  if (type === "estimate") return "a line on a requirement of the job ad tells a fact: an estimate rests on the other lines";
  if (states.size > 1) return "requirements in different states have a part each";
  const [state] = states;
  const told = statesIn(text, profile);
  if (told.size === 1 && told.has(state)) return null;
  if (isRewrite && told.size === 0 && MAY_GO.has(state)) return null;
  const { pl, en } = jobAd.states[state];
  return `the first sentence gives the state of the line and no other: „${pl}”, “${en}”; an answer on one part of the requirement, or on anything else, rests on the other lines that tell it`;
}

/**
 * The lines that may stand in for a claim, of which the first `max` are shown. Where not all fit, those of requirements come first,
 * for they hold the state; and where even they do not, the line that counts them stands for all: a few would read as all.
 */
export function standInsOf(grounds: readonly Ground[], max: number, { jobAd, fragments }: Pick<Candidate, "jobAd" | "fragments">): readonly Ground[] {
  if (jobAd === null || grounds.length <= max) return grounds;
  const isAsked = (ground: Ground): boolean => requirementOf(ground, { jobAd }) !== undefined;
  const asked = grounds.filter(isAsked);
  if (asked.length <= max) return [...asked, ...grounds.filter((ground) => !isAsked(ground))];
  const count = groundOf(fragments, jobAd.count);
  if (count === undefined) throw new Error(`no line ${jobAd.count}`);
  return [count];
}

/** What a visitor is shown for a ground: for a requirement the lines that prove its answer, never the answer itself. */
export function proofsOf(ground: Ground, candidate: Pick<Candidate, "jobAd" | "fragments">): Ground[] {
  const requirement = requirementOf(ground, candidate);
  if (requirement === undefined) return [ground];
  return requirement.lines.map((id) => {
    const proof = groundOf(candidate.fragments, id);
    if (proof === undefined) throw new Error(`no line ${id}`);
    return proof;
  });
}

/**
 * A piece of a stored answer with the lines of the requirements whose proofs it rests on and whose state it tells: the answer
 * keeps the proofs alone, and whoever rewrites the piece or compares it needs the state.
 */
export function withRequirement<Part extends Piece>(piece: Part, candidate: Pick<Candidate, "jobAd" | "fragments" | "profile">): Part {
  const { jobAd, fragments } = candidate;
  if (jobAd === null || piece.kind !== "fact") return piece;
  const held = new Set(piece.grounds.map(({ pl }) => pl));
  const answered = requirementLines(jobAd)
    .filter((_, at) => jobAd.requirements[at].lines.every((id) => held.has(groundOf(fragments, id)?.pl ?? "")))
    .map(({ pl, en }): Ground => ({ fragment: jobAd.fragment, pl, en }))
    .filter((line) => stateProblem({ type: "fact", text: piece.text, grounds: [line], answers: [] }, candidate) === null);
  return { ...piece, grounds: [...answered, ...piece.grounds] };
}
