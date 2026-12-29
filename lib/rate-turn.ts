import "server-only";
import { conversationEndS, ownConversation, refusalOf, refused, type Refused } from "./conversation.ts";
import { COMMENT_MAX_CHARS, messageLength } from "./limits.ts";
import { type Later, tellOfThumbDown } from "./notify.ts";
import { placesOf } from "./ratings.ts";
import { store } from "./store.ts";
import { styleKey } from "./style.ts";
import type { RatedPlace, Style, Thumb } from "./types.ts";

// What a visitor thinks of one version of an answer. It stands beside the conversation, so it neither waits for an
// answer being written nor is lost with one, and it asks no model and takes no question of the day.

export interface RateInput {
  recipient: string;
  conversationId: string;
  turn: number;
  style: Style;
  /** Null takes the rating back, and its comment with it. */
  thumb: Thumb | null;
  comment: string | null;
  later: Later;
}

export type RateOutcome = { ok: true } | Refused;

async function rate({ recipient, conversationId, turn, style, thumb, later, ...input }: RateInput): Promise<RateOutcome> {
  const comment = input.comment?.trim() || null;
  if (comment !== null && (thumb !== "down" || messageLength(comment) > COMMENT_MAX_CHARS)) {
    return refused("invalid_request");
  }
  const conversation = await ownConversation(conversationId, recipient);
  if (conversation === null) return refused("conversation_not_found");
  const place: RatedPlace = { conversationId, turn, style: styleKey(style) };
  if (!placesOf(conversation).some((other) => other.turn === turn && other.style === place.style)) {
    return refused("invalid_request");
  }

  if (thumb === null) {
    await store().deleteRating(place);
    return { ok: true };
  }
  const at = new Date().toISOString();
  const endS = conversationEndS(conversation);
  await store().saveRating(place, { thumb, comment, at }, endS);
  if (thumb === "down") {
    tellOfThumbDown(later, { recipient, conversationId, channel: conversation.channel, at }, { turn, endS });
  }
  return { ok: true };
}

export async function runRate(input: RateInput): Promise<RateOutcome> {
  try {
    return await rate(input);
  } catch (error) {
    return refusalOf(error);
  }
}
