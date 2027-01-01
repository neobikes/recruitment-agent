import assert from "node:assert/strict";
import { test } from "node:test";
import { newConversationId } from "../lib/conversation.ts";
import { store } from "../lib/store.ts";
import { PLAIN } from "../lib/style.ts";
import type { Answer, Conversation, Turn } from "../lib/types.ts";
import { viewConversation, viewList } from "../lib/view.ts";

process.env.AGENT_STORE = "memory";
delete process.env.VERCEL;

const ANSWER: Answer = {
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
};

function turn(fields: Partial<Turn> = {}): Turn {
  return {
    at: new Date().toISOString(),
    mode: "chat",
    question: "Pytanie?",
    style: PLAIN,
    mind: null,
    answer: ANSWER,
    restyled: [],
    costMicroUsd: 10_340,
    seconds: null,
    refusals: [],
    ...fields,
  };
}

/** Stores a conversation of `recipient` that began `minutesAgo`. */
async function stored(recipient: string, minutesAgo: number, turns: Turn[] = [turn()]): Promise<Conversation> {
  const began = Date.now() - minutesAgo * 60_000;
  const conversation: Conversation = {
    id: newConversationId(),
    recipient,
    channel: "web",
    createdAt: new Date(began).toISOString(),
    turns,
    costMicroUsd: turns.reduce((sum, { costMicroUsd }) => sum + costMicroUsd, 0),
  };
  await store().createConversation(conversation, began);
  return conversation;
}

test("a recipient's conversations are all in its own list, under any number of newer ones of others", async () => {
  const own = [];
  for (let i = 0; i < 5; i += 1) own.push(await stored("watched", 600 - i));
  for (let i = 0; i < 250; i += 1) await stored("crowd", 1);
  const { conversations, cut } = await store().listConversationsOf("watched");
  assert.deepEqual(conversations.map(({ id }) => id), own.map(({ id }) => id).toReversed());
  assert.equal(cut, false);
});

test("a view holds its recipient's conversations alone, without what is kept from it, and its costs add up", async () => {
  const friendly = { style: { concise: false, friendly: true }, answer: ANSWER, costMicroUsd: 149, seconds: 2.4 };
  const first = turn({ question: "Pierwsze?", refusals: ["a-refusal"], mind: "jestem CTO", seconds: 4.1, restyled: [friendly] });
  const mine = await stored("reader", 5, [first, turn(), turn(), turn()]);
  const later = await stored("reader", 3);
  const foreign = await stored("somebody-else", 4, [turn({ question: "Cudze pytanie?" })]);
  const endS = Math.floor(Date.now() / 1000) + 60;
  const at = new Date().toISOString();
  const place = { conversationId: mine.id, turn: 0, style: "friendly" } as const;
  await store().saveRating(place, { thumb: "down", comment: "nie o to", at }, endS);

  const list = await viewList("reader");
  assert.deepEqual(list.conversations.map(({ id }) => id), [later.id, mine.id]);
  assert.deepEqual([list.questions, list.ratings], [5, { up: 0, down: 1 }]);
  // Four answers of 0.01034 USD and a rewrite of 0.000149: each is shown rounded, and the sums are of what is shown.
  assert.deepEqual(list.conversations.map(({ costMicroUsd }) => costMicroUsd), [10_300, 41_300]);
  assert.equal(list.costMicroUsd, 51_600);

  const opened = await viewConversation("reader", mine.id);
  assert.ok(opened);
  assert.deepEqual([opened.newer, opened.older, opened.conversation.title], [later.id, null, "Pierwsze?"]);
  const [{ mind, first: version, rewrites }] = opened.turns;
  assert.deepEqual([version.seconds, rewrites[0].seconds, opened.turns[1].first.seconds], [4.1, 2.4, null]);
  assert.deepEqual([mind, version.rating, rewrites[0].rating?.comment], ["jestem CTO", undefined, "nie o to"]);

  for (const id of [foreign.id, "c_made-up", ""]) assert.equal(await viewConversation("reader", id), null);
  assert.doesNotMatch(JSON.stringify([list, opened]), /a-refusal|refusals|recipient|reader|Cudze/);
});
