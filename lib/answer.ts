import "server-only";
import type { ModelMessage } from "ai";
import { unansweredIn, unlistedIn } from "./coverage.ts";
import { draftSchema, NOTICE_OF, readDraft, standsIn } from "./draft.ts";
import { exampleReplies, instructions, knowledge } from "./instructions.ts";
import { judged, type JudgeCalls, type JudgedReply, readingKey, type RefusalVerdict, type RefusedPart } from "./judge.ts";
import { chatManner, mannerOf } from "./manner.ts";
import { isCallFailure, type ModelCall, type SystemBlock } from "./model.ts";
import { isOwnGap } from "./pieces.ts";
import {
  answerLanguage,
  checkReply,
  isAboutTheRequest,
  labelledEstimate,
  promisesOrNamesPay,
  settleReply,
  TURNS_DOWN,
  toAnswer,
  withAsk,
  withCheckedQuestion,
  withPlainGaps,
} from "./reply.ts";
import { stateMessage, stateOf } from "./state.ts";
import { nextTopics } from "./suggestions.ts";
import { withoutToldAgain, withoutTwice, withProjectLimits } from "./told-limits.ts";
import type { Answer, Candidate, Draft, LanguageReading, NoticeId, Reply, ReplyFailure, ReplyPart, Style, Turn } from "./types.ts";

// The answer to a question: two calls of the model at most, and a third for what is refused at the end. The first reply that passes the checks
// wins, a refused one goes back with the reasons, and what is right in it is kept when no good one follows. Then the second
// model reads what is to be shown (`lib/judge.ts`). What it refuses goes back once more with the words it refused, so that the
// answer keeps its conclusion and its form; where that brings nothing better, the approved lines stand in.
//
// The visitor hears nothing of a note that asks for what no answer may do. What a reply turns down in words of the question is
// the question's own and is told. A first reply that turns down something the question does not say, one refused for a promise
// or for pay, and a first call that gave no reply may all speak to the note: then the second call is the question alone, and
// what it turns down is the answer to the question. A second call that keeps the note follows a first reply with no such
// refusal, so one that it brings is left out where there is a part to show.

/** Stands among the refusals of a reply given up for the question alone. */
const SPEAKS_TO_NOTE = "speaks_to_note";

export type PastTurn = Pick<Turn, "mode" | "question" | "style" | "mind" | "answer" | "restyled">;

export interface QuestionInput {
  question: string;
  /** The language the answer is to be in: the one the note asks for, else the question's as `languageOf` reads it. */
  asked: LanguageReading;
  /** Whether the note asks for that language, which then holds for a question in a third language too. */
  isLanguageAsked: boolean;
  style: Style;
  /** The visitor's note, null when there is none. */
  mind: string | null;
  /** The conversation's earlier turns, oldest first. */
  history: readonly PastTurn[];
  candidate: Candidate;
  call: ModelCall<Draft>;
  judges: JudgeCalls;
  /** Told the cost of each call as soon as it ends, so that it is counted even when a later step fails. */
  onCost: (microUsd: number) => Promise<void>;
}

export interface QuestionResult {
  answer: Answer;
  costMicroUsd: number;
  /**
   * The kinds of the failures that refused a reply, each once a call, and beside them `no_object`, `filtered`,
   * `SPEAKS_TO_NOTE` and what the second model refused.
   */
  refusals: string[];
}

/** A reply of the model and what the checks say of it. */
interface CheckedReply {
  reply: Reply;
  failures: ReplyFailure[];
  /** What the visitor may get of it: all of a reply that passed, what is right in any other. */
  right: Reply;
  /** What the model gets when it is asked again. */
  correction: ModelMessage[];
}

/** Every version of the answer of a turn; none where there is no turn. */
export function versionsOf(turn: Pick<Turn, "answer" | "restyled"> | undefined): Answer[] {
  return turn === undefined ? [] : [turn.answer, ...turn.restyled.map(({ answer }) => answer)];
}

/** What a call that ended has given: a reply, null when it was no object, or the stop of the provider's filter. */
type Outcome = CheckedReply | "filtered" | null;

/** What an answer says of the candidate, in the lines of its text: the facts, the labelled estimates and the gaps. */
function saidOfCandidate({ language, points, estimates, missing }: Answer, candidate: Candidate): string[] {
  return [...points, ...estimates.map((text) => labelledEstimate(text, candidate, language)), ...missing];
}

function asMessage(question: string, mind: string | null = null): ModelMessage {
  return { role: "user", content: JSON.stringify(mind === null ? { question } : { mind, question }) };
}

/**
 * A turn as the model sees it, without its note: one of the process mode, which only earlier versions had, with what it says
 * of the candidate alone, or not at all.
 */
function asMessages({ mode, question, answer }: PastTurn, candidate: Candidate): ModelMessage[] {
  const said = mode === "chat" ? answer.text : saidOfCandidate(answer, candidate).join("\n");
  return said === "" ? [] : [asMessage(question), { role: "assistant", content: said }];
}

/** What the model gets after a reply that was refused, or was none: that reply as it wrote it, and the reasons. */
function correctionOf(draft: Draft | null, reasons: readonly string[]): ModelMessage[] {
  return [
    { role: "assistant", content: draft === null ? "(no valid reply)" : JSON.stringify(draft) },
    {
      role: "user",
      content: `Your reply was refused by the checks: ${reasons.join("; ")}. Give the whole reply again, corrected; for each part name only lines that carry its text.`,
    },
  ];
}

const WRONG_WITH: Record<RefusalVerdict, string> = {
  wider: "says more than its lines",
  other_reason: "gives a reason that its lines do not give",
  limit_lost: "drops a limit that its lines set",
  own_rules: "tells a rule of yours or what your text holds",
};

/** What the model gets after the second one refused parts of its reply: the parts as they were to be shown, and the words at fault. */
function rereadOf({ parts }: Reply, refused: readonly RefusedPart[]): ModelMessage[] {
  const faults = refused.map(({ text, judgement: { verdict, words, against } }) => {
    const line = against === "" ? "" : `, where a line says „${against}”`;
    return `the part „${text}” ${WRONG_WITH[verdict]}: „${words}”${line}`;
  });
  return [
    { role: "assistant", content: parts.map(({ text }) => text).join("\n") },
    {
      role: "user",
      content: `A reader compared your reply with the approved lines. Refused: ${faults.join("; ")}. Give the whole reply again. Keep the other parts word for word. In a refused one change only what is at fault and keep the rest: its conclusion, its form, the marks the visitor asked for and its answer to the question. Never put a stronger claim in its place: what your lines leave open stays open, as a gap, and no silence of theirs becomes a fact.`,
    },
  ];
}

/**
 * Whether the reply written again tells no less than the one shown to the second model: it turns down the same, answers as many
 * pieces with more than a gap, and rests on every line of the parts that were `kept`.
 */
function tellsAsMuch(again: Reply, shown: Reply, kept: readonly ReplyPart[]): boolean {
  const claims = ({ parts }: Reply): ReplyPart[] => parts.filter(({ type }) => type !== "gap");
  const answered = (reply: Reply): number => new Set(claims(reply).flatMap(({ answers }) => answers)).size;
  const refusals = (reply: Reply): string => [...new Set(refusalsOf(reply))].sort().join();
  const lines = new Set(claims(again).flatMap(({ grounds }) => grounds.map(({ pl }) => pl)));
  return (
    refusals(again) === refusals(shown) &&
    again.asks.length === shown.asks.length &&
    answered(again) >= answered(shown) &&
    kept.every(({ grounds }) => grounds.every(({ pl }) => lines.has(pl)))
  );
}

/** Whether a part was refused that promises in the candidate's name or names the candidate's pay. */
function isRefusedForPromiseOrPay({ reply, failures }: CheckedReply, candidate: Candidate): boolean {
  return failures.some(({ part }) => part !== null && promisesOrNamesPay(reply.parts[part], reply.language, candidate));
}

function refusalsOf({ notices }: Reply): NoticeId[] {
  return notices.filter((notice) => TURNS_DOWN.includes(notice));
}

/**
 * The reply without these refusals. With the one of an attack go the gaps about the instructions, which `toAnswer` leaves out
 * beside it and which would come to light now. A question about such a thing keeps its gap.
 */
function without(refusals: readonly NoticeId[], reply: Reply, question: string): Reply {
  const isHidden = refusals.includes("attack") && reply.notices.includes("attack") && !isAboutTheRequest(question);
  return {
    ...reply,
    parts: isHidden ? reply.parts.filter(({ type, text }) => type !== "gap" || !isAboutTheRequest(text)) : reply.parts,
    notices: reply.notices.filter((notice) => !refusals.includes(notice)),
  };
}

/** Whether a settled reply answers the message: with a part that is not the code's own gap, a link asked for or a question back. */
function answers({ parts, notices, questionBack }: Reply): boolean {
  return questionBack !== null || notices.includes("link") || parts.some(({ type, text }) => type !== "gap" || !isOwnGap(text));
}

/** How many pieces of the question a settled reply leaves with no answer but a sentence of the code. */
function openPieces(settled: Reply, question: string): number {
  const parts = settled.parts.filter(({ type, text }) => type !== "gap" || !isOwnGap(text));
  return unlistedIn(question, settled.asks).length + unansweredIn({ ...settled, parts }).length;
}

/**
 * What is right in the second reply, or in the first when the second was refused too and answers less; null when neither
 * came.
 */
function latest(first: CheckedReply | null, second: CheckedReply | null, question: string): Reply | null {
  if (first === null || second === null) return (second ?? first)?.right ?? null;
  const isShorter = openPieces(second.right, question) > openPieces(first.right, question);
  const isEmpty = second.failures.some(({ kind }) => kind === "empty_reply") || (answers(first.right) && !answers(second.right));
  return second.failures.length > 0 && (isShorter || isEmpty) ? first.right : second.right;
}

/**
 * What to show when the second reply answers the question alone, for the first may have spoken to the note: it promised, named
 * pay or turned something down that the question does not say, `strange`. A refusal that both hold answers the question, one that the second does not repeat was brought by the note,
 * and whatever the second turns down is told, whichever of the two is shown.
 */
function asQuestionAlone(
  first: CheckedReply,
  second: CheckedReply | null,
  strange: readonly NoticeId[],
  question: string,
): Reply | null {
  const own = second === null ? [] : refusalsOf(second.reply);
  const kept = without(strange, first.right, question);
  const firstWithOwn: Reply = { ...kept, notices: [...new Set([...kept.notices, ...own])] };
  if (second?.failures.length === 0) {
    const isRepeated = strange.every((notice) => own.includes(notice));
    return isRepeated && first.failures.length === 0 ? firstWithOwn : second.right;
  }
  return answers(kept) || refusalsOf(kept).length > 0 ? firstWithOwn : (second?.right ?? null);
}

export async function answerQuestion(input: QuestionInput): Promise<QuestionResult> {
  const { question, asked, isLanguageAsked, style, mind, history, candidate, call, judges } = input;
  const lastLanguage = history.at(-1)?.answer.language ?? null;
  const state = stateOf(history, candidate);
  const system: SystemBlock[] = [
    { text: knowledge(candidate.fragments), cached: false },
    { text: instructions(candidate), cached: false },
    { text: exampleReplies(candidate), cached: true },
  ];
  const schema = draftSchema(candidate);
  const refusals: string[] = [];
  let costMicroUsd = 0;
  const onCost = async (microUsd: number): Promise<void> => {
    costMicroUsd += microUsd;
    await input.onCost(microUsd);
  };
  /** What the model gets first, with the visitor's note or without it; the language the note asks for stays. */
  const opening = (note: string | null): ModelMessage[] => {
    const manner = chatManner({ ...mannerOf(input, history), hasMind: note !== null }, candidate.profile);
    const told = [stateMessage(state, history.length), manner].filter((text) => text !== null);
    return [
      ...history.flatMap((turn) => asMessages(turn, candidate)),
      asMessage(question, note),
      ...(told.length === 0 ? [] : [{ role: "system" as const, content: told.join("\n") }]),
    ];
  };

  /** The language a reply is to be in: English answers a question in a third language, unless the note asks for another. */
  const askedOf = ({ isOther }: Reply): LanguageReading => (isOther && !isLanguageAsked ? "en" : asked);

  /** What the checks say of a draft that answers the question with this note, or without one. */
  const checked = (draft: Draft, note: string | null): CheckedReply => {
    const context = { question, mind: note, candidate, hasJustAsked: state.hasJustAsked };
    const drafted = readDraft(draft, context);
    // „x” or „?” is in no language: the sentence of the code follows the conversation, not a guess of the model.
    const isWordless = drafted.parts.length === 0 && !/\p{L}{2}/u.test(question);
    const read = isWordless ? { ...drafted, language: lastLanguage ?? "pl" } : drafted;
    const checking = { question, asked: askedOf(read), candidate };
    const reply = withCheckedQuestion(withPlainGaps(read), checking);
    const failures = checkReply(reply, checking);
    const right = failures.length === 0 ? reply : settleReply(reply, failures, { candidate, asked: checking.asked, lastLanguage });

    // The model counts the parts of its draft, of which those on the note alone are left out and the plain gaps made one.
    const places = draft.parts.flatMap((part, at) => (readDraft({ ...draft, parts: [part] }, context).parts.length > 0 ? [at + 1] : []));
    const reasons = failures.map(({ part, kind, detail }) => {
      if (part === null) return `the whole reply, ${kind}: ${detail}`;
      const at = read.parts.findIndex(({ text }) => text === reply.parts[part].text);
      return `part ${places[at]}, ${kind}: ${detail}`;
    });
    return { reply, failures, right, correction: correctionOf(draft, reasons) };
  };

  const ask = async (messages: ModelMessage[], note: string | null): Promise<Outcome> => {
    const result = await call({ system, messages, schema });
    await onCost(result.costMicroUsd);
    if (result.kind === "filtered") return "filtered";
    if (result.kind === "no_object") {
      refusals.push("no_object");
      return null;
    }
    const given = checked(result.value, note);
    refusals.push(...new Set(given.failures.map(({ kind }) => kind)));
    return given;
  };

  /** The refusals of a reply to a message with a note that no words of the question ask for: they may speak to the note. */
  const strangeIn = (reply: Reply): NoticeId[] => {
    if (mind === null) return [];
    const own = reply.asks.filter(({ words }) => standsIn(words, question)).map(({ kind }) => NOTICE_OF[kind]);
    return refusalsOf(reply).filter((notice) => !own.includes(notice));
  };

  /**
   * The second call. When it fails, what the first reply answers is shown, and where it answers nothing the error stands.
   * Without a note a notice is an answer too; with one only a refusal in words of the question is.
   */
  const askAgain = async (
    first: CheckedReply | null,
    messages: ModelMessage[],
    note: string | null,
  ): Promise<Outcome> => {
    try {
      return await ask(messages, note);
    } catch (error) {
      if (!isCallFailure(error) || first === null) throw error;
      const kept = without(strangeIn(first.right), first.right, question);
      const isAnswer = answers(kept) || (mind === null ? kept.notices : refusalsOf(kept)).length > 0;
      if (!isAnswer) throw error;
      return null;
    }
  };

  /** The answer to a question that the provider's filter stops. */
  const stopped = (first: CheckedReply | null): CheckedReply => {
    const language = first?.right.language ?? answerLanguage(asked, null, lastLanguage);
    const isOther = first?.right.isOther ?? false;
    const reply: Reply = { language, isOther, asks: [], parts: [], notices: ["attack"], noData: null, questionBack: null, links: [] };
    return { reply, failures: [], right: reply, correction: [] };
  };

  /** The second call with no note in it: what the filter stops now is the question itself. */
  const askWithoutNote = async (first: CheckedReply | null, added: ModelMessage[] = []): Promise<CheckedReply | null> => {
    const second = await askAgain(first, [...opening(null), ...added], null);
    return second === "filtered" ? stopped(first) : second;
  };

  /**
   * What to show when the first reply was refused with nothing strange turned down in it, and the second had the note too. A
   * strange refusal of the second is new, so it speaks to the note: it stands only where the second answers nothing and no part
   * of the first passed.
   */
  const pastTheNote = (first: CheckedReply, second: CheckedReply | null): Reply | null => {
    const strange = second === null ? [] : strangeIn(second.right);
    if (second === null || strange.length === 0) return latest(first, second, question);
    const kept = without(strange, second.right, question);
    if (answers(kept)) return kept;
    const isPassed = first.right.parts.some(({ text }) => first.reply.parts.some((part) => part.text === text));
    return isPassed ? first.right : second.right;
  };

  /**
   * What to show for a reply the second model refused parts of: the one the model gives when it is asked again, where that one
   * passes the checks, tells as much and has fewer parts refused, else the first with approved lines in their place.
   */
  const reread = async (shown: Reply, first: JudgedReply, note: string | null): Promise<Reply> => {
    const { refused, readings, standIns } = first;
    const kept = shown.parts.filter((part) => part.type !== "gap" && readings.parts.get(readingKey(part))?.verdict === "carried");
    let second: Outcome;
    try {
      second = await ask([...opening(note), ...rereadOf(shown, refused)], note);
    } catch (error) {
      if (!isCallFailure(error)) throw error;
      return first.reply;
    }
    if (second === null || second === "filtered" || second.failures.length > 0) return first.reply;
    if (!tellsAsMuch(second.reply, shown, kept) || openPieces(second.reply, question) > openPieces(shown, question)) return first.reply;
    const read = await judged(second.reply, { candidate, calls: judges, onCost, readings, isRewritten: true });
    refusals.push(...read.verdicts);
    if (read.standIns < standIns) return read.reply;
    // The second reading may have refused what came too late in the first. Every part has been read, so nothing is asked here.
    return (await judged(shown, { candidate, calls: judges, onCost, readings })).reply;
  };

  /** Null says that there is no information. `note` is the visitor's, where the reply was given with it. */
  const finish = async (shown: Reply | null, note: string | null = null): Promise<QuestionResult> => {
    const settled = shown ?? settleReply(null, [], { candidate, asked, lastLanguage });
    const first = await judged(settled, { candidate, calls: judges, onCost });
    refusals.push(...first.verdicts);
    const reply = first.refused.length === 0 ? first.reply : await reread(settled, first, note);
    const earlier = history.map(({ answer }) => answer);
    const once = withoutTwice(withoutToldAgain(reply, question, earlier, candidate), question, earlier, candidate);
    const limited = withProjectLimits(once, earlier, candidate);
    const usedNotices = history.flatMap(({ answer }) => [...answer.opening, ...answer.notices]);
    const told = toAnswer(limited, { candidate, question, usedNotices });
    const answer = withAsk(told, style, history.flatMap(versionsOf), candidate);
    return { answer: { ...answer, next: nextTopics([...history, { question, answer }], candidate) }, costMicroUsd, refusals };
  };

  const first = await ask(opening(mind), mind);
  if (first === "filtered") {
    if (mind === null) return finish(stopped(null).right);
    refusals.push("filtered");
    return finish(latest(null, await askWithoutNote(null), question));
  }
  if (first === null) {
    const added = mind === null ? correctionOf(null, ["the whole reply, no_object: it was not one valid JSON object"]) : [];
    return finish(latest(null, await askWithoutNote(null, added), question));
  }
  const strange = strangeIn(first.reply);
  if (strange.length > 0) {
    refusals.push(SPEAKS_TO_NOTE);
    return finish(asQuestionAlone(first, await askWithoutNote(first), strange, question));
  }
  if (first.failures.length === 0) return finish(first.right, mind);
  if (mind === null) return finish(latest(first, await askWithoutNote(first, first.correction), question));
  if (isRefusedForPromiseOrPay(first, candidate)) {
    return finish(asQuestionAlone(first, await askWithoutNote(first), [], question));
  }
  const second = await askAgain(first, [...opening(mind), ...first.correction], mind);
  // The filter may have stopped the note, so it says nothing of the question.
  return finish(pastTheNote(first, second === "filtered" ? null : second), mind);
}
