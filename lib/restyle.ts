import "server-only";
import type { ModelMessage } from "ai";
import { z } from "zod";
import { versionsOf } from "./answer.ts";
import { rewriteInstructions, rewriteManner } from "./manner.ts";
import { isCallFailure, type ModelCall, type ModelResult, type SystemBlock } from "./model.ts";
import { type Piece, piecesOf, withTexts } from "./pieces.ts";
import { checkReply, composeText, exemptForms, hintsAtInsult, noticesIn } from "./reply.ts";
import { rewordingFindings } from "./rewording.ts";
import type { Answer, Candidate, ReplyPart, Style, Turn } from "./types.ts";

// An answer written in another style: a model rewrites its pieces, without the approved text, and each new text goes
// through the checks of an answer and is compared with the piece. The facts, the quotes and the code's own sentences stay.
// At most two calls: refused texts go back once with the reasons, and a piece refused twice keeps its words.

const MAX_ATTEMPTS = 2;

export interface Rewrite {
  /** One for each piece, in their order. */
  texts: string[];
}

const rewriteSchema: z.ZodType<Rewrite> = z.object({ texts: z.array(z.string()) });

export interface RestyleInput {
  /** The turn whose first answer is rewritten; it has pieces. */
  turn: Turn;
  /** The conversation's turns before it, oldest first. */
  earlier: readonly Turn[];
  style: Style;
  candidate: Candidate;
  call: ModelCall<Rewrite>;
  /** Told the cost of each call as soon as it ends, so that it is counted even when a later step fails. */
  onCost: (microUsd: number) => Promise<void>;
}

export interface RestyleResult {
  /** Null when a text was refused to the end and no other piece has new words. */
  answer: Answer | null;
  costMicroUsd: number;
}

/** Why the texts at some indices may not be shown. */
interface Refusal {
  texts: readonly number[];
  reason: string;
}

type CheckInput = Pick<RestyleInput, "turn" | "candidate">;

/** The candidate with every line the answer quotes, for the approved text may have changed since it was given. */
function asQuoted(candidate: Candidate, { sources }: Answer): Candidate {
  const fragments = candidate.fragments.map((fragment) => {
    const gone = sources.filter(({ id, quote }) => id === fragment.id && !fragment.text.includes(quote));
    return { ...fragment, text: [fragment.text, ...gone.map(({ quote }) => quote)].join("\n") };
  });
  return { ...candidate, fragments };
}

/** What the checks of an answer refuse in the texts. */
function checkRefusals(pieces: readonly Piece[], texts: readonly string[], { turn, candidate }: CheckInput): Refusal[] {
  const { language } = turn.answer;
  const parts = pieces.map(({ kind, quotes }, at): ReplyPart => ({ type: kind, quotes, text: texts[at] }));
  const failures = checkReply(
    { language, parts, notices: [], links: [] },
    { question: turn.question, asked: language, candidate: asQuoted(candidate, turn.answer) },
  );
  return [
    ...failures.map(({ part, kind, detail }) => ({
      texts: part === null ? parts.map((_, at) => at) : [part],
      reason: `${kind}: ${detail}`,
    })),
    ...parts.flatMap((part, at) =>
      hintsAtInsult(part) ? [{ texts: [at], reason: "insult: a gap names no insult and no crime" }] : [],
    ),
  ];
}

/** What the comparison with the pieces refuses. */
function rewordingRefusals(pieces: readonly Piece[], texts: readonly string[], input: CheckInput): Refusal[] {
  const { turn, candidate } = input;
  const approved = candidate.fragments.flatMap(({ text }) => text.split("\n"));
  const exempt = exemptForms(candidate.profile);
  return pieces.flatMap(({ text, quotes }, at) =>
    rewordingFindings(text, texts[at], {
      language: turn.answer.language,
      exempt,
      known: [...approved, ...quotes.map(({ quote }) => quote)],
    }).map((reason) => ({ texts: [at], reason })),
  );
}

function sentBack(reasons: readonly string[], count: number): ModelMessage {
  return {
    role: "user",
    content: `Your reply was refused by the checks: ${reasons.join("; ")}. Give all ${count} texts again, in the order of the pieces, corrected.`,
  };
}

export async function restyle(input: RestyleInput): Promise<RestyleResult> {
  const { turn, earlier, style, candidate, call, onCost } = input;
  const { question, answer } = turn;
  const pieces = piecesOf(answer);
  const system: SystemBlock[] = [{ text: rewriteInstructions(candidate.profile), cached: false }];
  const shown = pieces.map(({ kind, text, quotes }) => ({ kind, text, quotes: quotes.map(({ quote }) => quote) }));
  let messages: ModelMessage[] = [
    { role: "user", content: JSON.stringify({ question, language: answer.language, pieces: shown }) },
    { role: "system", content: rewriteManner(style, candidate.profile) },
  ];
  /** The texts that passed; null where none has. */
  const passed: (string | null)[] = pieces.map(() => null);
  const hasNewWords = (): boolean => passed.some((text, at) => text !== null && text !== pieces[at].text);
  let costMicroUsd = 0;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS && passed.includes(null); attempt += 1) {
    let result: ModelResult<Rewrite>;
    try {
      result = await call({ system, messages, schema: rewriteSchema });
    } catch (error) {
      if (!isCallFailure(error) || !hasNewWords()) throw error;
      break;
    }
    costMicroUsd += result.costMicroUsd;
    await onCost(result.costMicroUsd);

    if (result.kind === "filtered") break;
    const given = result.kind === "object" ? result.value.texts : null;
    const reasons: string[] = [];
    if (given === null) {
      reasons.push("it was not one valid JSON object");
    } else if (given.length !== pieces.length) {
      reasons.push(`there are ${given.length} texts for ${pieces.length} pieces`);
    } else {
      // A text that has passed stays, whatever stands in its place now.
      const texts = passed.map((text, at) => text ?? given[at]);
      const refusals = [checkRefusals, rewordingRefusals].flatMap((check) => check(pieces, texts, input));
      const refused = new Set(refusals.flatMap((refusal) => refusal.texts));
      for (const [at, text] of texts.entries()) if (!refused.has(at)) passed[at] = text;
      reasons.push(...refusals.map((refusal) => `text ${refusal.texts.map((at) => at + 1).join(", ")}, ${refusal.reason}`));
    }
    messages = [
      ...messages,
      { role: "assistant", content: given === null ? "(no valid reply)" : JSON.stringify({ texts: given }) },
      sentBack(reasons, pieces.length),
    ];
  }

  // A short answer may read the same in the wanted style: then every text has passed.
  if (passed.includes(null) && !hasNewWords()) return { answer: null, costMicroUsd };
  const rewritten: Omit<Answer, "text"> = {
    ...withTexts(answer, pieces.map(({ text }, at) => passed[at] ?? text)),
    notices: noticesIn(answer, style, versionsOf(earlier.at(-1)), candidate),
  };
  const text = composeText(rewritten, candidate);
  return { answer: { ...rewritten, text }, costMicroUsd };
}
