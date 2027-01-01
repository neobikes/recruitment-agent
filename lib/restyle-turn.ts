import "server-only";
import { candidate } from "../candidate/index.ts";
import { admit } from "./admission.ts";
import { refusalOf, refused, type Refused, stopwatch, withConversation } from "./conversation.ts";
import { callModel, JUDGES } from "./model.ts";
import { piecesOf } from "./pieces.ts";
import { restyle } from "./restyle.ts";
import { store } from "./store.ts";
import { askedStyle, isSameStyle } from "./style.ts";
import type { Conversation, Restyled, RestyledPayload, Style } from "./types.ts";

// An answer of a conversation in another style. It is made once and stored beside the first answer; it takes one of the
// questions of the day and none of the conversation's turns. A style that is already there costs nothing.

export interface RestyleRequestInput {
  recipient: string;
  conversationId: string;
  /** Of the turn in the conversation: the page may not know of the last one, whose answer got lost on its way. */
  place: number;
  concise: boolean;
}

export type RestyleOutcome = { ok: true; payload: RestyledPayload } | Refused;

async function restyleTurn(conversation: Conversation, place: number, style: Style): Promise<RestyleOutcome> {
  const { recipient, turns } = conversation;
  const turn = turns.at(place);
  if (turn === undefined || piecesOf(turn.answer).length === 0) return refused("invalid_request");
  if (isSameStyle(turn.style, style)) return { ok: true, payload: { style, answer: turn.answer } };

  const earlier = turns.slice(0, place);
  /** Stores the rewrite as the one asked for last. */
  const keep = async (restyled: Restyled, addedCost: number): Promise<RestyleOutcome> => {
    const others = turn.restyled.filter((other) => !isSameStyle(other.style, style));
    const saved = await store().saveConversation({
      ...conversation,
      turns: turns.with(place, { ...turn, restyled: [...others, restyled] }),
      costMicroUsd: conversation.costMicroUsd + addedCost,
    });
    return saved ? { ok: true, payload: { style, answer: restyled.answer } } : refused("conversation_not_found");
  };

  const ready = turn.restyled.find((other) => isSameStyle(other.style, style));
  if (ready !== undefined) return keep(ready, 0);

  const taken = stopwatch();
  const admission = await admit(recipient, new Date());
  if (!admission.ok) return admission;
  const { onCost } = admission;
  const { answer, costMicroUsd } = await restyle({ turn, earlier, style, candidate, call: callModel, judges: JUDGES, onCost });
  return answer === null ? refused("upstream_error") : keep({ style, answer, costMicroUsd, seconds: taken() }, costMicroUsd);
}

export async function runRestyle(input: RestyleRequestInput): Promise<RestyleOutcome> {
  const { recipient, conversationId, place } = input;
  const style = askedStyle(input.concise);
  try {
    return await withConversation(conversationId, recipient, (conversation) => restyleTurn(conversation, place, style));
  } catch (error) {
    return refusalOf(error);
  }
}
