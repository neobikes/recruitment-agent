import { groundOf } from "./lines.ts";
import { comesFrom } from "./mend.ts";
import { sentencesIn } from "./sentences.ts";
import type { Answer, Candidate, Reply, ReplyPart } from "./types.ts";
import { BEFORE_LAUNCH, folded, terms, TESTS_ALONE, wordsOf } from "./wording.ts";

// What the code sees to itself: the limit of a project nobody real uses yet stands in the first answer that names it, and what a
// visitor has heard is not told again unasked. Pure.

function saysUnfinished(text: string): boolean {
  return BEFORE_LAUNCH.test(text) || TESTS_ALONE.test(text);
}

/**
 * The reply with the approved sentence of each unfinished project that it tells of and does not limit, once, after the first
 * naming, unless one of the `earlier` answers of the conversation named the project and said that it has not launched: a trial on
 * test accounts says less. It tells of one with a line of the project's own fragment or with any line that sets the limit: „kod
 * Magazynu czytał do maja” is of the candidate's work and needs none.
 */
export function withProjectLimits(reply: Reply, earlier: readonly Answer[], { profile, fragments }: Candidate): Reply {
  if (reply.parts.some(({ type, text }) => type !== "gap" && saysUnfinished(text))) return reply;
  return profile.unfinished.reduce((limited, { names, sentence, line }) => {
    const named = new RegExp(terms(...names), "iu");
    const ground = groundOf(fragments, line);
    if (ground === undefined) throw new Error(`no line ${line}`);
    if (earlier.map(saidIn).some((said) => named.test(said) && BEFORE_LAUNCH.test(said))) return limited;
    const at = limited.parts.findIndex(
      ({ type, text, grounds }) =>
        type !== "gap" && named.test(text) && grounds.some(({ fragment, pl }) => fragment === ground.fragment || saysUnfinished(pl)),
    );
    if (at === -1) return limited;
    const part = limited.parts[at];
    const grounds = part.grounds.some(({ pl }) => pl === ground.pl) ? part.grounds : [...part.grounds, ground];
    return { ...limited, parts: limited.parts.with(at, { ...part, grounds, text: `${part.text} ${sentence[limited.language]}` }) };
  }, reply);
}

const sentencesOf = (text: string): string[] => sentencesIn(text).map(({ start, end }) => text.slice(start, end));

/** What an answer says itself, without the sentences of the code. */
const saidIn = ({ points, estimates }: Answer): string => [...points, ...estimates].join("\n");

/**
 * The reply without the sentences that only tell again a limit the conversation has told, unless the message asks for it. One
 * that names anything else beside the limit stays, for it may be the answer, and a piece keeps its only one.
 */
export function withoutToldAgain(reply: Reply, question: string, earlier: readonly Answer[], { profile }: Candidate): Reply {
  const told = earlier.flatMap((answer) => sentencesOf(saidIn(answer)));
  const says = (said: RegExp, text: string): boolean => said.test(text.replace(/’/g, "'"));
  const again = profile.once
    .filter(({ asked }) => !new RegExp(terms(...asked), "iu").test(question))
    .map(({ said }) => new RegExp(terms(...said), "iu"))
    .map((said) => ({ said, told: told.filter((sentence) => says(said, sentence)) }))
    .filter((limit) => limit.told.length > 0);
  const asksForLimits = reply.asks.some(({ kind }) => kind === "limits" || kind === "judge");
  if (again.length === 0 || asksForLimits) return reply;

  const names = profile.nameForms.join(" ");
  const isAgain = (sentence: string): boolean =>
    again.some((limit) => says(limit.said, sentence) && comesFrom(sentence, `${names} ${limit.told.join(" ")}`, 1));
  return withoutSentences(reply, isAgain);
}

/**
 * The reply without the sentences of its facts and estimates that `isLeftOut` names, in their order. A piece keeps its only
 * answer. `isOpening` is said of the first sentence of a part that is the first to answer a piece: that sentence is the answer.
 */
function withoutSentences(reply: Reply, isLeftOut: (sentence: string, isOpening: boolean) => boolean): Reply {
  const parts = reply.parts.reduce<ReplyPart[]>((kept, part, at) => {
    if (part.type === "gap") return [...kept, part];
    const sentences = sentencesOf(part.text);
    const isFirst = part.answers.some((ask) => !kept.some(({ type, answers }) => type !== "gap" && answers.includes(ask)));
    const left = sentences.filter((sentence, place) => !isLeftOut(sentence, place === 0 && isFirst));
    if (left.length === sentences.length) return [...kept, part];
    if (left.length > 0) return [...kept, { ...part, text: left.join(" ") }];
    const others = [...kept, ...reply.parts.slice(at + 1)].filter(({ type }) => type !== "gap");
    return others.length > 0 && part.answers.every((ask) => others.some(({ answers }) => answers.includes(ask))) ? kept : [...kept, part];
  }, []);
  return { ...reply, parts };
}

/** What asks for things that were told: a summary, a list of what is known. */
const ASKS_AGAIN = new RegExp(
  terms(...wordsOf("podsum- streść streszcz- zbierz zebrać zebraną powtórz- przypomnij- porównaj- summar- recap repeat compare again")),
  "iu",
);
const TELLS_OVER: ReadonlySet<string> = new Set(["who", "why", "limits", "judge"]);
/** „Tak.” and „Od zaraz.” may be said twice. */
const REPEATED_MIN_WORDS = 5;

/**
 * The reply without a sentence said twice: one that stands in it already or in an earlier answer, word for word, and one that
 * only tells again that a project has not launched, once the reply has told it. The sentence that answers a piece stays, told or
 * not. An earlier answer counts for nothing where the message asks for a whole: a summary, who the candidate is, the limits.
 */
export function withoutTwice(reply: Reply, question: string, earlier: readonly Answer[], { profile, fragments }: Candidate): Reply {
  const keyOf = (sentence: string): string => (folded(sentence).match(/[\p{L}\p{N}]+/gu) ?? []).join(" ");
  const isLong = (key: string): boolean => key.split(" ").length >= REPEATED_MIN_WORDS;
  const isWhole = ASKS_AGAIN.test(question) || reply.asks.some(({ kind }) => TELLS_OVER.has(kind));
  const told = new Set(isWhole ? [] : earlier.flatMap((answer) => sentencesOf(saidIn(answer))).map(keyOf));
  const projects = profile.unfinished.map(({ names, line }) => {
    const ground = groundOf(fragments, line);
    return { named: new RegExp(terms(...names), "iu"), limit: `${ground?.pl} ${ground?.en}` };
  });
  const limited = new Set<number>();
  return withoutSentences(reply, (sentence, isOpening) => {
    const key = keyOf(sentence);
    if (isLong(key) && told.has(key) && !isOpening) return true;
    told.add(key);
    if (!saysUnfinished(sentence)) return false;
    const onlyLimits = projects.map(({ limit }) => comesFrom(sentence, limit, 1));
    const isAgain = projects.some((_, at) => onlyLimits[at] && limited.has(at));
    projects.forEach(({ named }, at) => {
      if (named.test(sentence) || onlyLimits[at]) limited.add(at);
    });
    return isAgain && !isOpening;
  });
}
