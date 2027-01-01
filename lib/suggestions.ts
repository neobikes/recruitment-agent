import { isTold, linesOf } from "./state.ts";
import type { Answer, Candidate, Topic, Turn } from "./types.ts";

// The questions the chat offers under an answer: approved ones, each with an answer in the text, none asked or told yet. The
// code picks them by what was just told, with no model. Pure.

/** How many stand under an answer. */
const OFFERED = 2;

type AnsweredTurn = Pick<Turn, "question" | "answer">;

/** The topic that holds most of the lines, the one where they stand higher winning a tie; undefined for no line of any. */
function topicOf(lines: readonly string[], topics: readonly Topic[]): Topic | undefined {
  const weigh = (topic: Topic): number =>
    lines.reduce((sum, id) => {
      const at = topic.lines.indexOf(id);
      return at === -1 ? sum : sum + 1 + 1 / (at + 1);
    }, 0);
  const [best] = topics.map((topic) => ({ topic, weight: weigh(topic) })).sort((a, b) => b.weight - a.weight);
  return best !== undefined && best.weight > 0 ? best.topic : undefined;
}

/** The ids of the topics to offer after the last of `turns`. */
export function nextTopics(turns: readonly AnsweredTurn[], candidate: Candidate): string[] {
  const { topics } = candidate;
  const told = turns.map(({ answer }) => linesOf(answer, candidate));
  const current = told.toReversed().map((lines) => topicOf(lines, topics)).find((topic) => topic !== undefined);
  const byId = (id: string): Topic | undefined => topics.find((topic) => topic.id === id);
  const lines = told.flat();
  const questions = turns.map(({ question }) => question);
  const last = told.at(-1) ?? [];

  const near = current && byId(current.near);
  const touched = topics.filter((topic) => topic !== current && topic.lines.some((id) => last.includes(id)));
  const further = near && byId(near.near);
  const ordered = [near, ...touched, further, ...topics].filter((topic) => topic !== undefined);
  const open = [...new Set(ordered)].filter((topic) => topic !== current && !isTold(topic, lines, questions));
  return open.slice(0, OFFERED).map(({ id }) => id);
}

/** The questions of an answer's topics, in its language; none for a topic that is gone. */
export function suggestedQuestions({ next, language }: Pick<Answer, "next" | "language">, topics: readonly Pick<Topic, "id" | "question">[]): string[] {
  return (next ?? []).flatMap((id) => topics.find((topic) => topic.id === id)?.question[language] ?? []);
}
