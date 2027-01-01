import "server-only";
import type { ModelMessage } from "ai";
import { z } from "zod";
import { versionsOf } from "./answer.ts";
import { type JudgeCalls, judgePart } from "./judge.ts";
import { textsIn } from "./lines.ts";
import { rewriteInstructions, rewriteManner } from "./manner.ts";
import { isCallFailure, type ModelCall, type ModelResult, type SystemBlock } from "./model.ts";
import { type Piece, piecesOf, withTexts } from "./pieces.ts";
import { checkReply, composeText, exemptForms, hintsAtInsult, noticesIn } from "./reply.ts";
import { stateProblem, withRequirement } from "./requirement-answers.ts";
import { rewordingFindings } from "./rewording.ts";
import type { Answer, Candidate, Reply, ReplyPart, Style, Turn } from "./types.ts";

// An answer written in another style: a model rewrites its pieces, without the approved text, and each new text goes
// through the checks of an answer and is compared with the piece and, by the second model, with the approved lines. The
// facts, the quotes and the code's own sentences stay. Refused texts go back with the reasons, and short versions that are
// not much shorter once; a piece refused to the end keeps its words.

/** A shorter version is the harder one: it may lose a word that limits. */
const maxAttempts = ({ concise }: Style): number => (concise ? 3 : 2);

/** A piece of fewer words has nothing to leave out. */
const LONG_PIECE_WORDS = 12;
/** What share of a long piece's words its short version is asked for, and above which one short versions go back once. */
const WANTED_SHARE = 0.6;
const REFUSED_SHARE = 0.7;

const wordCount = (text: string): number => text.split(/\s+/).filter(Boolean).length;
const isLong = (text: string, { concise }: Style): boolean => concise && wordCount(text) >= LONG_PIECE_WORDS;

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
  judges: JudgeCalls;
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

type CheckInput = Pick<RestyleInput, "turn" | "candidate" | "style">;

/**
 * What the checks of an answer refuse in the texts. Whether every piece of the message is answered was checked before. The state of
 * a requirement is read here by the rule for a rewrite, which may leave „Tak” or „Nie” out.
 */
function checkRefusals(pieces: readonly Piece[], texts: readonly string[], { turn, candidate }: CheckInput): Refusal[] {
  const { language } = turn.answer;
  const parts = pieces.map(({ kind, grounds }, at): ReplyPart => ({ type: kind, grounds, text: texts[at], answers: [] }));
  const reply: Reply = { language, isOther: false, asks: [], parts, notices: [], noData: null, questionBack: null, links: [] };
  const failures = checkReply(reply, { question: turn.question, asked: language, candidate }).filter(
    ({ kind }) => kind !== "unanswered" && kind !== "too_many_parts" && kind !== "state",
  );
  return [
    ...failures.map(({ part, kind, detail }) => ({
      texts: part === null ? parts.map((_, at) => at) : [part],
      reason: `${kind}: ${detail}`,
    })),
    ...parts.flatMap((part, at) =>
      hintsAtInsult(part) ? [{ texts: [at], reason: "insult: a gap names no insult and no crime" }] : [],
    ),
    ...parts.flatMap((part, at) => {
      const wrongState = stateProblem(part, candidate, { isRewrite: true });
      return wrongState === null ? [] : [{ texts: [at], reason: `state: ${wrongState}` }];
    }),
  ];
}

/** What the comparison with the pieces refuses. */
function rewordingRefusals(pieces: readonly Piece[], texts: readonly string[], input: CheckInput): Refusal[] {
  const { turn, candidate, style } = input;
  const approved = (["pl", "en"] as const).flatMap((language) => textsIn(candidate.fragments, language));
  const exempt = exemptForms(candidate.profile);
  return pieces.flatMap(({ text, grounds }, at) =>
    rewordingFindings(text, texts[at], {
      language: turn.answer.language,
      exempt,
      known: [...approved, ...grounds.map(({ pl }) => pl)],
      isShorter: style.concise,
    }).map((reason) => ({ texts: [at], reason })),
  );
}

/** Which new texts of long pieces are not much shorter, where the whole is not either. */
function longRefusals(pieces: readonly Piece[], texts: readonly string[], { style }: CheckInput): Refusal[] {
  if (wordCount(texts.join(" ")) <= wordCount(pieces.map(({ text }) => text).join(" ")) * REFUSED_SHARE) return [];
  return pieces.flatMap(({ text }, at) => {
    const [before, after] = [wordCount(text), wordCount(texts[at])];
    if (!isLong(text, style) || after <= before * REFUSED_SHARE) return [];
    return [{ texts: [at], reason: `it has ${after} words, and at most ${Math.floor(before * WANTED_SHARE)} are wanted: leave a detail out` }];
  });
}

function sentBack(reasons: readonly string[], count: number): ModelMessage {
  return {
    role: "user",
    content: `Your reply was refused by the checks: ${reasons.join("; ")}. Give all ${count} texts again, in the order of the pieces, corrected.`,
  };
}

export async function restyle(input: RestyleInput): Promise<RestyleResult> {
  const { turn, earlier, style, candidate, call, judges } = input;
  const { question, answer } = turn;
  const pieces = piecesOf(answer).map((piece) => withRequirement(piece, candidate));
  const system: SystemBlock[] = [{ text: rewriteInstructions(candidate.profile), cached: false }];
  const shown = pieces.map(({ kind, text, grounds }) => ({
    kind,
    text,
    quotes: grounds.map(({ pl }) => pl),
    ...(isLong(text, style) && { most_words: Math.floor(wordCount(text) * WANTED_SHARE) }),
  }));
  let messages: ModelMessage[] = [
    { role: "user", content: JSON.stringify({ question, language: answer.language, pieces: shown }) },
    { role: "system", content: rewriteManner(style) },
  ];
  /** The texts that passed; null where none has. */
  const passed: (string | null)[] = pieces.map(() => null);
  /** The texts of the first reply that are right but too long: each stands in for a later one that is refused or longer. */
  const spare: (string | null)[] = pieces.map(() => null);
  const hasNewWords = (): boolean => passed.some((text, at) => text !== null && text !== pieces[at].text);
  let costMicroUsd = 0;
  const onCost = async (microUsd: number): Promise<void> => {
    costMicroUsd += microUsd;
    await input.onCost(microUsd);
  };

  for (let attempt = 1; attempt <= maxAttempts(style) && passed.includes(null); attempt += 1) {
    let result: ModelResult<Rewrite>;
    try {
      result = await call({ system, messages, schema: rewriteSchema });
    } catch (error) {
      if (!isCallFailure(error) || !(hasNewWords() || spare.some((text) => text !== null))) throw error;
      break;
    }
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
      const wrong = [checkRefusals, rewordingRefusals].flatMap((check) => check(pieces, texts, input));
      const long = attempt === 1 ? longRefusals(pieces, texts, input) : [];
      const isWrong = new Set(wrong.flatMap((refusal) => refusal.texts));
      const refusals = [...wrong, ...long];
      // The second model reads each new text of a fact or an estimate that the code finds right.
      const judged = await Promise.all(
        pieces.map(async ({ kind, text: before, grounds }, at): Promise<Refusal[]> => {
          const text = texts[at];
          if (kind === "gap" || text === before || passed[at] !== null || isWrong.has(at)) return [];
          const judgement = await judgePart({ type: kind, text, grounds }, { candidate, calls: judges, onCost });
          if (judgement?.verdict === "carried") return [];
          const words = judgement === null ? "" : `: „${judgement.words}” is not what the quotes say`;
          return [{ texts: [at], reason: `${judgement?.verdict ?? "it was not compared in time"}${words}` }];
        }),
      );
      refusals.push(...judged.flat());
      const mayStand = (at: number): boolean => !isWrong.has(at) && judged[at].length === 0;
      for (const at of long.flatMap((refusal) => refusal.texts)) if (mayStand(at)) spare[at] = texts[at];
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

  for (const [at, text] of spare.entries()) {
    const later = passed[at];
    if (text !== null && (later === null || wordCount(later) > wordCount(text))) passed[at] = text;
  }

  // A short answer may read the same in the wanted style: then every text has passed.
  if (passed.includes(null) && !hasNewWords()) return { answer: null, costMicroUsd };
  const rewritten: Omit<Answer, "text"> = {
    ...withTexts(answer, pieces.map(({ text }, at) => passed[at] ?? text)),
    notices: noticesIn(answer, style, earlier.flatMap(versionsOf), candidate),
  };
  const text = composeText(rewritten, candidate);
  return { answer: { ...rewritten, text }, costMicroUsd };
}
