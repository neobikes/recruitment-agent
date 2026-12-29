import { isSameStyle, styleKey } from "./style.ts";
import type { Answer, Conversation, RatedPlace, Ratings, Style } from "./types.ts";

// Which versions of its answers a conversation holds, and what was thought of them. Pure.

export interface RatingCounts {
  up: number;
  down: number;
}

export function placeKey({ conversationId, turn, style }: RatedPlace): string {
  return `${conversationId}:${turn}:${style}`;
}

/** The place of every stored version of every answer: the first one of each turn, then its rewrites. */
export function placesOf({ id, turns }: Conversation): RatedPlace[] {
  return turns.flatMap(({ style, restyled }, turn) =>
    [style, ...restyled.map((rewrite) => rewrite.style)].map((each) => ({
      conversationId: id,
      turn,
      style: styleKey(each),
    })),
  );
}

/** The answer of a turn in a style; null when the conversation holds none. */
export function versionAt({ turns }: Conversation, turn: number, style: Style): Answer | null {
  if (turn >= turns.length) return null;
  const { answer, style: first, restyled } = turns[turn];
  return [{ style: first, answer }, ...restyled].find((version) => isSameStyle(version.style, style))?.answer ?? null;
}

export function countRatings(ratings: Ratings, conversations: readonly Conversation[]): RatingCounts {
  const thumbs = conversations.flatMap(placesOf).map((place) => ratings[placeKey(place)]?.thumb);
  return { up: thumbs.filter((thumb) => thumb === "up").length, down: thumbs.filter((thumb) => thumb === "down").length };
}
