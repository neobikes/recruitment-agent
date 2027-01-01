import "server-only";
import { z } from "zod";
import { candidate } from "../candidate/index.ts";
import { admit } from "./admission.ts";
import { answerQuestion } from "./answer.ts";
import {
  conversationEndS,
  newConversationId,
  refusalOf,
  refused,
  type Refused,
  stopwatch,
  withConversation,
} from "./conversation.ts";
import { languageAsked, languageOf } from "./language.ts";
import { CONVERSATION_MAX_TURNS, MESSAGE_MAX_CHARS, messageLength, MIND_MAX_CHARS, warsawDay } from "./limits.ts";
import { callModel, JUDGES } from "./model.ts";
import { type Later, tellOfQuestion } from "./notify.ts";
import { toAnswer } from "./reply.ts";
import { store } from "./store.ts";
import { askedStyle } from "./style.ts";
import { suggestedQuestions } from "./suggestions.ts";
import { talkProposal } from "./talk-days.ts";
import type {
  Answer,
  AnswerPayload,
  Channel,
  Conversation,
  Reply,
  Style,
  Turn,
  WebAnswerPayload,
} from "./types.ts";
import { uiText } from "./ui-text.ts";

// A turn: one message through the conversation, the limits, the model and the store. The lock comes before the
// read and the conversation before the limits, so a refused message uses no question of the day.

/** What a message may ask of its answer: the short style and a hint. A field left out, or null, was not sent. */
export const mannerSchema = z.object({
  concise: z.boolean().nullish(),
  mind: z.string().nullish(),
});
export type SentManner = z.infer<typeof mannerSchema>;

export interface TurnInput {
  recipient: string;
  channel: Channel;
  message: string;
  /** What the way it came calls the message: an error names it so. */
  messageField: string;
  /** Null begins a conversation. */
  conversationId: string | null;
  manner: SentManner;
  later: Later;
}

/** An input whose message and note are trimmed and within their limits. */
interface CheckedInput extends Omit<TurnInput, "manner" | "messageField"> {
  style: Style;
  /** The visitor's note for this answer. */
  mind: string | null;
}

/** `endS` is the end of the conversation, in Unix seconds. */
export type TurnOutcome = { ok: true; payload: WebAnswerPayload; endS: number } | Refused;

/** The chat's own answer; one that holds nothing says that there is no information. */
function standing(answer: Answer, question: string): Answer {
  const { language, opening, points, estimates, missing, notices, question_back } = answer;
  if (question_back !== null || [opening, points, estimates, missing, notices].some((texts) => texts.length > 0)) return answer;
  const parts: Reply["parts"] = [{ type: "gap", grounds: [], text: uiText.no_information[language], answers: [] }];
  const reply: Reply = { language, isOther: false, asks: [], parts, notices: [], noData: null, questionBack: null, links: [] };
  return toAnswer(reply, { candidate, question, usedNotices: [] });
}

async function answer(input: CheckedInput, existing: Conversation | null): Promise<TurnOutcome> {
  const { recipient, channel, message, style, mind, later } = input;
  const now = new Date();
  const taken = stopwatch();
  const admission = await admit(recipient, now);
  if (!admission.ok) return admission;

  const turns = existing?.turns ?? [];
  const wanted = mind === null ? null : languageAsked(mind);
  const made = await answerQuestion({
    question: message,
    asked: wanted ?? languageOf(message),
    isLanguageAsked: wanted !== null && wanted !== "unknown",
    style,
    mind,
    history: turns,
    candidate,
    call: callModel,
    judges: JUDGES,
    onCost: admission.onCost,
  });
  const turn: Turn = {
    at: now.toISOString(),
    mode: "chat",
    question: message,
    style,
    mind,
    restyled: [],
    ...made,
    answer: standing(made.answer, message),
    seconds: taken(),
  };
  const before = existing ?? { id: newConversationId(), recipient, channel, createdAt: turn.at, turns: [], costMicroUsd: 0 };
  const conversation: Conversation = {
    ...before,
    turns: [...turns, turn],
    costMicroUsd: before.costMicroUsd + turn.costMicroUsd,
  };
  if (existing === null) {
    await store().createConversation(conversation, now.getTime());
  } else if (!(await store().saveConversation(conversation))) {
    return refused("conversation_not_found");
  }
  tellOfQuestion(later, { recipient, conversationId: conversation.id, channel, at: turn.at });
  const payload = { ...turn.answer, conversation_id: conversation.id, turn: before.turns.length, ai_generated: true } as const;
  return { ok: true, payload, endS: conversationEndS(conversation) };
}

/** The visitor's note without the space around it; an empty one is none. */
function noteOf({ mind }: SentManner): string | null {
  return mind?.trim() || null;
}

async function run({ manner, messageField, ...input }: TurnInput): Promise<TurnOutcome> {
  const { conversationId } = input;
  const message = input.message.trim();
  if (message === "") return { ...refused("invalid_request"), wrong: { name: messageField, problem: "is empty" } };
  if (messageLength(message) > MESSAGE_MAX_CHARS) return refused("message_too_long");
  const mind = noteOf(manner);
  if (mind !== null && messageLength(mind) > MIND_MAX_CHARS) return refused("mind_too_long");
  const checked: CheckedInput = { ...input, message, style: askedStyle(manner.concise ?? false), mind };
  if (conversationId === null) return answer(checked, null);
  return withConversation(conversationId, input.recipient, async (existing) =>
    existing.turns.length >= CONVERSATION_MAX_TURNS ? refused("conversation_limit") : answer(checked, existing),
  );
}

export async function runTurn(input: TurnInput): Promise<TurnOutcome> {
  try {
    return await run(input);
  } catch (error) {
    return refusalOf(error);
  }
}

/** Each field of `manner` that was sent, said back; of a note only whether it was used. */
function repeated(manner: SentManner): Pick<AnswerPayload, keyof SentManner> {
  const { concise, mind } = manner;
  return {
    ...(typeof concise === "boolean" && { concise }),
    ...(typeof mind === "string" && { mind: noteOf(manner) !== null }),
  };
}

/** The answer as a program gets it, from the one the browser gets and what the message asked of it. */
export function toAnswerPayload(answer: Omit<WebAnswerPayload, "turn">, manner: SentManner): AnswerPayload {
  const { status, text, sources, conversation_id, language, missing, estimates, links, ai_generated } = answer;
  const suggestions = suggestedQuestions(answer, candidate.topics);
  const { profile, texts } = candidate;
  const talk = talkProposal(sources, { texts: texts.talk, email: profile.email, language, today: warsawDay(new Date()) });
  return {
    status,
    text,
    sources: sources.map(({ kind: _, ...source }) => source),
    conversation_id,
    language,
    missing,
    estimate:
      estimates.length === 0
        ? null
        : { label: texts.estimate_label[language], text: estimates.join(" ") },
    links,
    ...(talk !== null && { talk }),
    ai_generated,
    ...(suggestions.length > 0 && { suggestions }),
    ...repeated(manner),
  };
}
