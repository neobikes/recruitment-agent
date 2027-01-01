import { allLines, lineIdOf } from "./lines.ts";
import type { Answer, Candidate, Topic, Turn } from "./types.ts";

// What a conversation has told so far, read from its stored answers: the lines, the topics, the parts of the last answer and
// whether it asked something. The model hears it after the newest message, as facts. Pure.

export interface ConversationState {
  /** Ids of the lines told, in the order they were. */
  lines: string[];
  /** Those of them that are limits. */
  limits: string[];
  /** Ids of the topics told or asked for. */
  topics: string[];
  /** The parts of the last answer as the visitor sees them, each by the ids of its lines; null for a gap. */
  lastParts: (string[] | null)[];
  hasJustAsked: boolean;
}

type AnsweredTurn = Pick<Turn, "question" | "answer">;

/** Ids of the lines an answer rests on, each once; a line reworded since has none. */
export function linesOf({ sources }: Pick<Answer, "sources">, { fragments }: Pick<Candidate, "fragments">): string[] {
  return [...new Set(sources.flatMap(({ quote }) => lineIdOf(fragments, quote) ?? []))];
}

/** Its parts in the order they are shown in; none in an answer stored before their quotes were kept. */
function partsOf({ points, estimates, missing, order, sources, grounds }: Answer, { fragments }: Candidate): (string[] | null)[] {
  if (grounds === null) return [];
  const linesAt = (places: readonly number[]): string[] => linesOf({ sources: places.map((at) => sources[at]) }, { fragments });
  const parts = {
    points: points.map((_, at) => linesAt(grounds.points[at])),
    estimates: estimates.map((_, at) => linesAt(grounds.estimates[at])),
    missing: missing.map(() => null),
  };
  return order === null ? [...parts.points, ...parts.estimates, ...parts.missing] : order.map(({ kind, index }) => parts[kind][index]);
}

const asked = (question: string): string => question.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(" ") ?? "";

/** A topic is told once its strongest line is, or its question has been asked. */
export function isTold(topic: Topic, lines: readonly string[], questions: readonly string[]): boolean {
  const own = Object.values(topic.question).map(asked);
  return lines.includes(topic.lines[0]) || questions.some((question) => own.includes(asked(question)));
}

export function stateOf(history: readonly AnsweredTurn[], candidate: Candidate): ConversationState {
  const lines = [...new Set(history.flatMap(({ answer }) => linesOf(answer, candidate)))];
  const limiting = new Set(candidate.fragments.filter(({ kind }) => kind === "limitation").map(({ id }) => id));
  const isLimit = new Set(allLines(candidate.fragments).filter(({ fragment }) => limiting.has(fragment)).map(({ id }) => id));
  const questions = history.map(({ question }) => question);
  const last = history.at(-1)?.answer;
  return {
    lines,
    limits: lines.filter((id) => isLimit.has(id)),
    topics: candidate.topics.filter((topic) => isTold(topic, lines, questions)).map(({ id }) => id),
    lastParts: last === undefined ? [] : partsOf(last, candidate),
    hasJustAsked: (last?.question_back ?? null) !== null,
  };
}

/** What a message such as „a to drugie?” goes on from: without it the model picks a thing that no answer has told. */
function lastPartsMessage(parts: ConversationState["lastParts"]): string {
  const numbered = parts.map((lines, at) => `${at + 1}: ${lines === null ? "a gap" : lines.join(", ") || "no line"}`).join("; ");
  const second = parts.length > 1 ? "part 2" : "what its text names second";
  return (
    (parts.length > 0 ? `The parts of your last answer, in order, by their lines: ${numbered}. ` : "") +
    `A message that names nothing itself goes on from your last answer, never from a thing that none of your answers named: „a to drugie?” is ${second}, or the second thing your question named if you asked one. ` +
    `To such a message, name that thing in the first sentence and tell more of it${parts.length > 1 ? "; this is clear, so ask nothing back" : ""}.`
  );
}

/** The state in words; null before the first answer. */
export function stateMessage({ lines, limits, topics, lastParts, hasJustAsked }: ConversationState, turns: number): string | null {
  if (turns === 0) return null;
  const list = (ids: readonly string[]): string => (ids.length === 0 ? "none" : ids.join(", "));
  return (
    `This conversation so far. Lines told: ${list(lines)}. Limits told: ${list(limits)}. Topics told: ${list(topics)}. ` +
    `Your last answer asked the visitor ${hasJustAsked ? "a question, so this one asks none" : "nothing"}. ${lastPartsMessage(lastParts)}`
  );
}
