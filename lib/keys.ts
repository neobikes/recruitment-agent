/** What the models may cost in one calendar month. */
export const SPEND_CAP_MICRO_USD = 45_000_000;
/** What the models may cost for one recipient in one day in Warsaw. */
export const LINK_DAY_CAP_MICRO_USD = 1_500_000;

/** Every key begins alike, so that a database user may be limited to these keys alone. */
export const KEYS = {
  paused: "agent2:paused",
  revoked: "agent2:revoked",
  /** Every conversation, by the time it began. */
  conversations: "agent2:conversations",
  /** The same of one recipient. */
  conversationsOf: (recipient: string) => `agent2:conversations:${recipient}`,
  /** `month` is `YYYY-MM` in UTC, as the limit of an Anthropic workspace counts. */
  spend: (month: string) => `agent2:spend:${month}`,
  spendDay: (recipient: string, day: string) => `agent2:spend-day:${recipient}:${day}`,
  minute: (recipient: string) => `agent2:minute:${recipient}`,
  day: (recipient: string, day: string) => `agent2:day:${recipient}:${day}`,
  conversation: (id: string) => `agent2:conversation:${id}`,
  lock: (id: string) => `agent2:lock:${id}`,
  /** `place` as `placeKey` of `lib/ratings.ts` writes it. */
  rating: (place: string) => `agent2:rating:${place}`,
  /** A mail of a thumb down has been sent about this turn. */
  notified: (conversationId: string, turn: number) => `agent2:notified:${conversationId}:${turn}`,
  /** A mail of the first question of this day in Warsaw has been sent. */
  notifiedDay: (recipient: string, day: string) => `agent2:notified-day:${recipient}:${day}`,
  handover: (linkId: string) => `agent2:handover:${linkId}`,
} as const;
