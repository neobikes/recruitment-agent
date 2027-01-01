import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { CONVERSATION_COOKIE, TALK_COOKIE_PREFIX } from "../lib/auth.ts";
import { browserTalks } from "../lib/browser-talks.ts";
import { newConversationId } from "../lib/conversation.ts";
import { placeKey } from "../lib/ratings.ts";
import { store, StoreUnavailable } from "../lib/store.ts";
import { PLAIN } from "../lib/style.ts";
import type { Conversation, RatedPlace, Rating, Turn } from "../lib/types.ts";
import { isUnreadable, viewConversation, viewList } from "../lib/view.ts";

process.env.AGENT_STORE = "memory";
delete process.env.VERCEL;

const TURN: Turn = {
  at: new Date().toISOString(),
  mode: "chat",
  question: "Tajne pytanie?",
  style: PLAIN,
  mind: null,
  answer: {
    status: "answered",
    language: "pl",
    points: ["Odpowiedź."],
    estimates: [],
    missing: [],
    opening: [],
    notices: [],
    question_back: null,
    order: null,
    next: null,
    sources: [],
    grounds: { points: [[]], estimates: [] },
    links: [],
    process: null,
    text: "Odpowiedź.",
  },
  restyled: [],
  costMicroUsd: 100,
  seconds: null,
  refusals: [],
};
const { answer: _, ...unanswered } = TURN;
/** A turn whose record lacks its answer, which no schema of the store lets through. */
const BAD_TURN = unanswered as Turn;

/** Stores a conversation of `recipient` that began `minutesAgo`, and returns its id. */
async function stored(recipient: string, minutesAgo: number, turn: Turn): Promise<string> {
  const began = Date.now() - minutesAgo * 60_000;
  const conversation: Conversation = {
    id: newConversationId(),
    recipient,
    channel: "web",
    createdAt: new Date(began).toISOString(),
    turns: [turn],
    costMicroUsd: turn.costMicroUsd,
  };
  await store().createConversation(conversation, began);
  return conversation.id;
}

/** The lines written to the log from now on; none of them reaches the screen. */
function logged(context: TestContext): () => unknown[][] {
  const { mock } = context.mock.method(console, "error", () => {});
  return () => mock.calls.map((call) => call.arguments);
}

/** The cookies of a browser that keeps `ids` and asked in the last of them last. */
const cookiesOf = (...ids: string[]) => [
  ...ids.map((id) => ({ name: `${TALK_COOKIE_PREFIX}${id}`, value: "1" })),
  { name: CONVERSATION_COOKIE, value: ids[ids.length - 1] },
];

test("one record that cannot be read is left out of a list, counted and logged by its id alone", async (context) => {
  const older = await stored("mixed", 3, TURN);
  const bad = await stored("mixed", 2, BAD_TURN);
  const newer = await stored("mixed", 1, TURN);
  const lines = logged(context);

  const list = await store().listConversationsOf("mixed");
  assert.deepEqual(list.conversations.map(({ id }) => id), [newer, older]);
  assert.deepEqual(list.unreadable, [bad]);
  assert.deepEqual(lines(), [["a stored conversation cannot be read:", bad]]);

  const view = await viewList("mixed");
  assert.deepEqual([view.conversations.length, view.unreadable], [2, 1]);
  const opened = await viewConversation("mixed", newer);
  assert.equal(opened?.older, older);
});

test("an address of a record that cannot be read is told from one that is not there, to its recipient alone", async (context) => {
  logged(context);
  const good = await stored("owner-of-it", 2, TURN);
  const bad = await stored("owner-of-it", 1, BAD_TURN);
  await stored("another", 1, TURN);
  assert.equal(await viewConversation("owner-of-it", bad), null);
  assert.equal(await isUnreadable("owner-of-it", bad), true);
  for (const id of [good, newConversationId()]) assert.equal(await isUnreadable("owner-of-it", id), false);
  assert.equal(await isUnreadable("another", bad), false);
});

test("a list of which nothing can be read is a store that failed, and an empty one is not", async (context) => {
  logged(context);
  await stored("all-bad", 2, BAD_TURN);
  await stored("all-bad", 1, BAD_TURN);
  await assert.rejects(store().listConversationsOf("all-bad"), StoreUnavailable);
  assert.deepEqual(await store().listConversationsOf("nobody"), { conversations: [], unreadable: [], cut: false });
});

test("a record that cannot be read never closes the chat, and is named only when the address asks for it", async (context) => {
  logged(context);
  const bad = await stored("visitor", 2, BAD_TURN);
  const alone = cookiesOf(bad);
  assert.deepEqual(await browserTalks("visitor", alone, null), { talks: [], opened: null });
  assert.deepEqual(await browserTalks("visitor", alone, bad), { talks: [], opened: null, isUnreadable: true });
  assert.deepEqual(await browserTalks("visitor", alone, newConversationId()), { talks: [], opened: null });

  const good = await stored("visitor", 1, TURN);
  const { talks, opened } = await browserTalks("visitor", cookiesOf(good, bad), good);
  assert.deepEqual([talks.map(({ id }) => id), opened?.id], [[good], good]);
});

test("a rating that cannot be read is left out beside a good one, and logged by its place alone", async (context) => {
  const lines = logged(context);
  const good: RatedPlace = { conversationId: newConversationId(), turn: 0, style: "plain" };
  const bad: RatedPlace = { ...good, turn: 1 };
  const rating: Rating = { thumb: "up", comment: null, at: new Date().toISOString() };
  const endS = Math.floor(Date.now() / 1000) + 60;
  await store().saveRating(good, rating, endS);
  await store().saveRating(bad, { ...rating, thumb: "sideways", comment: "tajny komentarz" } as unknown as Rating, endS);
  assert.deepEqual(await store().loadRatings([bad, good]), { [placeKey(good)]: rating });
  assert.deepEqual(lines(), [["a stored rating cannot be read:", placeKey(bad)]]);
});
