import "server-only";
import { countRatings, placeKey, placesOf, type RatingCounts } from "./ratings.ts";
import { store } from "./store.ts";
import { styleKey } from "./style.ts";
import type { Answer, Channel, Conversation, Rating, Ratings, Restyled, Style, Turn } from "./types.ts";

// What a recipient reads of its own conversations: the one module `/view` takes them from. It starts from the list of
// that recipient alone, so a conversation of another is never loaded, and it copies field by field: why a reply was
// refused, whose the conversation is and what the month has cost stay here.

export interface ViewedVersion {
  style: Style;
  answer: Answer;
  costMicroUsd: number;
  /** How long it took; null for an answer stored before that was kept. */
  seconds: number | null;
  rating: Rating | undefined;
}

export interface ViewedTurn {
  question: string;
  /** The visitor's note the answer was given with. */
  mind: string | null;
  first: ViewedVersion;
  rewrites: ViewedVersion[];
}

export interface ViewedConversation {
  id: string;
  createdAt: string;
  channel: Channel;
  /** The first question. */
  title: string;
  questions: number;
  costMicroUsd: number;
  ratings: RatingCounts;
}

export interface ViewedList {
  conversations: ViewedConversation[];
  /** How many could not be read and are not among them. */
  unreadable: number;
  /** Whether older ones are kept and not listed. */
  cut: boolean;
  questions: number;
  costMicroUsd: number;
  ratings: RatingCounts;
}

export interface OpenedConversation {
  conversation: ViewedConversation;
  turns: ViewedTurn[];
  /** The ids of its neighbours in the list. */
  newer: string | null;
  older: string | null;
}

/** To 0.0001 USD, as the page shows it: every sum is of what stands there, so the reader's own sum agrees. */
function rounded(microUsd: number): number {
  return Math.round(microUsd / 100) * 100;
}

const sum = (amounts: readonly number[]) => amounts.reduce((total, amount) => total + amount, 0);

const costsOf = ({ costMicroUsd, restyled }: Turn) => [costMicroUsd, ...restyled.map((rewrite) => rewrite.costMicroUsd)];

function viewed(conversation: Conversation, ratings: Ratings): ViewedConversation {
  const { id, createdAt, channel, turns } = conversation;
  return {
    id,
    createdAt,
    channel,
    title: turns[0].question,
    questions: turns.length,
    costMicroUsd: sum(turns.flatMap(costsOf).map(rounded)),
    ratings: countRatings(ratings, [conversation]),
  };
}

export async function viewList(recipient: string): Promise<ViewedList> {
  const list = await store().listConversationsOf(recipient);
  const ratings = await store().loadRatings(list.conversations.flatMap(placesOf));
  const conversations = list.conversations.map((conversation) => viewed(conversation, ratings));
  return {
    conversations,
    unreadable: list.unreadable.length,
    cut: list.cut,
    questions: sum(conversations.map(({ questions }) => questions)),
    costMicroUsd: sum(conversations.map(({ costMicroUsd }) => costMicroUsd)),
    ratings: countRatings(ratings, list.conversations),
  };
}

/** Null when the recipient's list does not hold it, whether it is gone, somebody else's or made up, or cannot be read. */
export async function viewConversation(recipient: string, id: string): Promise<OpenedConversation | null> {
  const { conversations } = await store().listConversationsOf(recipient);
  const at = conversations.findIndex((conversation) => conversation.id === id);
  if (at === -1) return null;
  const conversation = conversations[at];
  const ratings = await store().loadRatings(placesOf(conversation));
  const version = (turn: number, { style, answer, costMicroUsd, seconds }: Restyled): ViewedVersion => ({
    style,
    answer,
    costMicroUsd: rounded(costMicroUsd),
    seconds,
    rating: ratings[placeKey({ conversationId: id, turn, style: styleKey(style) })],
  });
  return {
    conversation: viewed(conversation, ratings),
    turns: conversation.turns.map((turn, index) => ({
      question: turn.question,
      mind: turn.mind,
      first: version(index, turn),
      rewrites: turn.restyled.map((rewrite) => version(index, rewrite)),
    })),
    newer: conversations[at - 1]?.id ?? null,
    older: conversations[at + 1]?.id ?? null,
  };
}

/** Whether the recipient's list holds it with a record that cannot be read: what a null of `viewConversation` leaves open. */
export async function isUnreadable(recipient: string, id: string): Promise<boolean> {
  return (await store().listConversationsOf(recipient)).unreadable.includes(id);
}
