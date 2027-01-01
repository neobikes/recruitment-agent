import { groundOf } from "../lib/lines.ts";
import type { JudgeCalls } from "../lib/judge.ts";
import type { AskKind, Candidate, Draft, Ground, NoticeId, PartType, Reply, ReplyPart } from "../lib/types.ts";
import { candidate as invented } from "./fixture.ts";

// Replies for the tests, about the invented candidate unless another is named: a part names the lines it rests on by their ids.

export function ground(id: string, { fragments }: Pick<Candidate, "fragments"> = invented): Ground {
  const found = groundOf(fragments, id);
  if (found === undefined) throw new Error(`no line ${id}`);
  return found;
}

type On = string | Ground;

const part =
  (type: PartType) =>
  (text: string, ...on: On[]): ReplyPart => ({
    type,
    grounds: on.map((each) => (typeof each === "string" ? ground(each) : each)),
    text,
    answers: [0],
  });
export const fact = part("fact");
export const estimate = part("estimate");
export const gap = (text: string): ReplyPart => part("gap")(text);

const KIND_OF: Partial<Record<NoticeId, AskKind>> = { link: "send", other_recruitments: "other_jobs" };
export const kindOf = (notice: NoticeId): AskKind => KIND_OF[notice] ?? (notice as AskKind);

/** A reply to a question of one piece, in which a sentence of the code answers what no part does. */
export function reply(parts: ReplyPart[], rest: Partial<Reply> = {}, question = "Co potrafi?"): Reply {
  const { notices = [] } = rest;
  const told = notices.map((notice) => ({ words: question, kind: kindOf(notice), label: null }));
  const asks = parts.length === 0 && told.length > 0 ? told : [{ words: question, kind: "plain" as const, label: null }, ...told];
  return { language: "pl", isOther: false, asks, parts, notices, noData: null, questionBack: null, links: [], ...rest };
}

/** The candidate with one more line, in a fragment of its own whose id is 8: "8.1". */
export function withLine(of: Candidate, pl: string, en: string, kind: "fact" | "limitation" = "fact"): Candidate {
  const title = { pl: "Dopisane", en: "Added" };
  return { ...of, fragments: [...of.fragments, { id: 8, title, kind, lines: [{ id: "8.1", pl, en }] }] };
}

/** A part of a draft, by the ids of its lines. */
export type DraftPart = Draft["parts"][number];
export const drafted =
  (type: PartType) =>
  (text: string, ...lines: string[]): DraftPart => ({ type, lines, text, answers: [1] });

/** What the model writes to a message: one plain piece that the parts answer, and a piece for each further kind. */
export function draft(question: string, parts: DraftPart[], kinds: AskKind[] = [], rest: Partial<Draft> = {}): Draft {
  const plain = parts.length === 0 && kinds.length > 0 ? [] : [{ words: question, kind: "plain" as const }];
  return {
    language: "pl",
    asks: [...plain, ...kinds.map((kind) => ({ words: question, kind }))],
    no_data: "",
    parts,
    question_back: null,
    links: [],
    ...rest,
  };
}

/** The second model, finding nothing wrong at no cost. */
export const CARRYING: JudgeCalls = {
  part: async () => ({ kind: "object", value: { words: "", against: "", verdict: "carried" }, costMicroUsd: 0 }),
  gap: async () => ({ kind: "object", value: { line: "", words: "", verdict: "open" }, costMicroUsd: 0 }),
};
