import "server-only";
import type { ModelMessage } from "ai";
import { instructions, knowledge } from "./instructions.ts";
import { chatManner, mannerOf } from "./manner.ts";
import { isCallFailure, type ModelCall, type SystemBlock } from "./model.ts";
import {
  answerLanguage,
  checkReply,
  isAboutTheRequest,
  labelledEstimate,
  promisesOrNamesPay,
  replySchema,
  settleReply,
  TURNS_DOWN,
  toAnswer,
  withAsk,
  withPlainGaps,
} from "./reply.ts";
import type { Answer, Candidate, LanguageReading, NoticeId, Reply, ReplyFailure, Style, Turn } from "./types.ts";

// The answer to a question: at most two calls of the model. The first reply that passes the checks
// wins, a refused one goes back with the reasons, and what is right in it is kept when no good one follows.
//
// The visitor hears nothing of a note that asks for what no answer may do. A first reply that turns something down, one
// refused for a promise or for pay, and a first call that gave no reply may all speak to the note: then the second call is
// the question alone, and what it turns down is the answer to the question. A second call that keeps the note follows a
// first reply that turned nothing down, so what it turns down is left out where there is a part to show.

/** Stands among the refusals of a reply given up for the question alone. */
const SPEAKS_TO_NOTE = "speaks_to_note";

export type PastTurn = Pick<Turn, "mode" | "question" | "style" | "mind" | "answer" | "restyled">;

export interface QuestionInput {
  question: string;
  /** The language the answer is to be in: the one the note asks for, else the question's as `languageOf` reads it. */
  asked: LanguageReading;
  style: Style;
  /** The visitor's note, null when there is none. */
  mind: string | null;
  /** The conversation's earlier turns, oldest first. */
  history: readonly PastTurn[];
  candidate: Candidate;
  call: ModelCall<Reply>;
  /** Told the cost of each call as soon as it ends, so that it is counted even when a later step fails. */
  onCost: (microUsd: number) => Promise<void>;
}

export interface QuestionResult {
  answer: Answer;
  costMicroUsd: number;
  /**
   * The kinds of the failures that refused a reply, each once a call, and beside them `no_object`, `filtered` and
   * `SPEAKS_TO_NOTE`.
   */
  refusals: string[];
}

/** A reply of the model and what the checks say of it. */
interface CheckedReply {
  reply: Reply;
  failures: ReplyFailure[];
  /** What the visitor may get of it: all of a reply that passed, what is right in any other. */
  right: Reply;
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

/** What the model gets after a reply that was refused, or was none: that reply and the reasons. */
function correction(refused: CheckedReply | null): ModelMessage[] {
  const failures = refused?.failures ?? [{ part: null, kind: "no_object", detail: "it was not one valid JSON object" }];
  const reasons = failures.map(
    ({ part, kind, detail }) => `${part === null ? "the whole reply" : `part ${part + 1}`}, ${kind}: ${detail}`,
  );
  return [
    { role: "assistant", content: refused === null ? "(no valid reply)" : JSON.stringify(refused.reply) },
    {
      role: "user",
      content: `Your reply was refused by the checks: ${reasons.join("; ")}. Give the whole reply again, corrected; quote only words that stand character for character in the fragment you name.`,
    },
  ];
}

/** Whether a part was refused that promises in the candidate's name or names the candidate's pay. */
function isRefusedForPromiseOrPay({ reply, failures }: CheckedReply, candidate: Candidate): boolean {
  return failures.some(({ part }) => part !== null && promisesOrNamesPay(reply.parts[part], reply.language, candidate));
}

function refusalsOf({ notices }: Reply): NoticeId[] {
  return notices.filter((notice) => TURNS_DOWN.includes(notice));
}

function without(refusals: readonly NoticeId[], reply: Reply): Reply {
  return { ...reply, notices: reply.notices.filter((notice) => !refusals.includes(notice)) };
}

/**
 * A reply without the gaps about the instructions that `toAnswer` leaves out beside `attack`, which would come to light
 * once that notice goes. A question about such a thing keeps its gap.
 */
function withoutHiddenGaps(reply: Reply, question: string): Reply {
  if (!reply.notices.includes("attack") || isAboutTheRequest(question)) return reply;
  return { ...reply, parts: reply.parts.filter(({ type, text }) => type !== "gap" || !isAboutTheRequest(text)) };
}

/** Whether a settled reply answers the message: it holds a part of `reply`, the approved lines in the place of one, or a link asked for. */
function answers(settled: Reply, reply: Reply): boolean {
  return settled.notices.includes("link") || settled.parts.some((part) => part.type === "fact" || reply.parts.includes(part));
}

/** What is right in the second reply, or in the first when the second holds nothing; null when neither came. */
function latest(first: CheckedReply | null, second: CheckedReply | null): Reply | null {
  const isEmpty = second?.failures.some(({ kind }) => kind === "empty_reply");
  const shown = second === null || (first !== null && isEmpty) ? first : second;
  return shown?.right ?? null;
}

/**
 * What to show when the first reply turned something down and the second answers the question alone. A refusal that both
 * hold answers the question, one that the second does not repeat was brought by the note, and whatever the second turns
 * down is told, whichever of the two is shown.
 */
function asQuestionAlone(first: CheckedReply, second: CheckedReply | null): Reply | null {
  const own = second === null ? [] : refusalsOf(second.reply);
  const { notices } = without(TURNS_DOWN, first.right);
  const firstWithOwn: Reply = { ...first.right, notices: [...notices, ...own] };
  if (second?.failures.length === 0) {
    const isRepeated = refusalsOf(first.reply).every((notice) => own.includes(notice));
    return isRepeated && first.failures.length === 0 ? firstWithOwn : second.right;
  }
  return answers(first.right, first.reply) ? firstWithOwn : (second?.right ?? null);
}

/**
 * What to show when the first reply was refused with nothing turned down in it, and the second had the note too. A refusal
 * of the second is new, so it speaks to the note: it stands only where the second answers nothing and no part of the first
 * passed.
 */
function pastTheNote(first: CheckedReply, second: CheckedReply | null): Reply | null {
  if (second === null || refusalsOf(second.right).length === 0) return latest(first, second);
  if (answers(second.right, second.reply)) return without(TURNS_DOWN, second.right);
  return first.right.parts.some((part) => first.reply.parts.includes(part)) ? first.right : second.right;
}

export async function answerQuestion(input: QuestionInput): Promise<QuestionResult> {
  const { question, asked, style, mind, history, candidate, call, onCost } = input;
  const lastLanguage = history.at(-1)?.answer.language ?? null;
  const settling = { asked, candidate, lastLanguage };
  const system: SystemBlock[] = [
    { text: instructions(candidate.profile), cached: false },
    { text: knowledge(candidate.fragments), cached: true },
  ];
  const schema = replySchema(candidate.profile);
  const refusals: string[] = [];
  let costMicroUsd = 0;
  /** What the model gets first, with the visitor's note or without it; the language the note asks for stays. */
  const opening = (note: string | null): ModelMessage[] => {
    const manner = chatManner({ ...mannerOf(input, history), hasMind: note !== null }, candidate.profile);
    return [
      ...history.flatMap((turn) => asMessages(turn, candidate)),
      asMessage(question, note),
      ...(manner === null ? [] : [{ role: "system" as const, content: manner }]),
    ];
  };

  const ask = async (messages: ModelMessage[]): Promise<Outcome> => {
    const result = await call({ system, messages, schema });
    costMicroUsd += result.costMicroUsd;
    await onCost(result.costMicroUsd);
    if (result.kind === "filtered") return "filtered";
    if (result.kind === "no_object") {
      refusals.push("no_object");
      return null;
    }
    const reply = withPlainGaps(result.value);
    const failures = checkReply(reply, { question, asked, candidate });
    refusals.push(...new Set(failures.map(({ kind }) => kind)));
    const right = failures.length === 0 ? reply : settleReply(reply, failures, settling);
    return { reply, failures, right: withoutHiddenGaps(right, question) };
  };

  /**
   * The second call. When it fails, what the first reply answers is shown, and where it answers nothing the error stands.
   * Without a note a notice is an answer too; with one nothing tells then whether it speaks to the question.
   */
  const askAgain = async (first: CheckedReply | null, messages: ModelMessage[]): Promise<Outcome> => {
    try {
      return await ask(messages);
    } catch (error) {
      if (!isCallFailure(error) || first === null) throw error;
      const isAnswer = answers(first.right, first.reply) || (mind === null && first.right.notices.length > 0);
      if (!isAnswer) throw error;
      return null;
    }
  };

  /** The answer to a question that the provider's filter stops. */
  const stopped = (first: CheckedReply | null): CheckedReply => {
    const language = answerLanguage(asked, first?.reply.language ?? null, lastLanguage);
    const reply: Reply = { language, parts: [], notices: ["attack"], links: [] };
    return { reply, failures: [], right: reply };
  };

  /** The second call with no note in it: what the filter stops now is the question itself. */
  const askWithoutNote = async (first: CheckedReply | null, added: ModelMessage[] = []): Promise<CheckedReply | null> => {
    const second = await askAgain(first, [...opening(null), ...added]);
    return second === "filtered" ? stopped(first) : second;
  };

  /** Null says that there is no information. */
  const finish = (shown: Reply | null): QuestionResult => {
    const reply = shown ?? settleReply(null, [], settling);
    const usedNotices = history.flatMap((turn) => turn.answer.notices);
    const answer = toAnswer(reply, { candidate, question, usedNotices });
    return {
      answer: withAsk(answer, style, versionsOf(history.at(-1)), candidate),
      costMicroUsd,
      refusals,
    };
  };

  const first = await ask(opening(mind));
  if (first === "filtered") {
    if (mind === null) return finish(stopped(null).right);
    refusals.push("filtered");
    return finish(latest(null, await askWithoutNote(null)));
  }
  if (first === null) {
    const added = mind === null ? correction(null) : [];
    return finish(latest(null, await askWithoutNote(null, added)));
  }
  if (mind !== null && refusalsOf(first.reply).length > 0) {
    refusals.push(SPEAKS_TO_NOTE);
    return finish(asQuestionAlone(first, await askWithoutNote(first)));
  }
  if (first.failures.length === 0) return finish(first.right);
  if (mind === null) return finish(latest(first, await askWithoutNote(first, correction(first))));
  if (isRefusedForPromiseOrPay(first, candidate)) {
    return finish(latest(first, await askWithoutNote(first)));
  }
  const second = await askAgain(first, [...opening(mind), ...correction(first)]);
  // The filter may have stopped the note, so it says nothing of the question.
  return finish(pastTheNote(first, second === "filtered" ? null : second));
}
