import assert from "node:assert/strict";
import { test } from "node:test";
import { POST as postChat } from "../app/api/chat/route.ts";
import { POST as postDelete } from "../app/api/delete/route.ts";
import { CONVERSATION_COOKIE, SESSION_COOKIE, TALK_COOKIE_PREFIX } from "../lib/auth.ts";
import { conversationEndS, newConversationId } from "../lib/conversation.ts";
import { placeKey, placesOf } from "../lib/ratings.ts";
import { store, upstashStore } from "../lib/store.ts";
import type { Conversation, RatedPlace, Rating, WebAnswerPayload } from "../lib/types.ts";
import { chatReply, FACT, modelGives, tokenOf } from "./anthropic.ts";

const ORIGIN = "https://assistant.example.com";
const RATING: Rating = { thumb: "down", comment: "nie o to pytam", at: "2026-03-14T10:05:00Z" };

const talkCookie = (id: string) => `${TALK_COOKIE_PREFIX}${id}`;

/** The headers of a browser signed in as `recipient` that has asked in `talks`, in the last of them last. */
function browser(recipient: string, talks: readonly string[]) {
  const last = talks.at(-1);
  const cookies = [
    `${SESSION_COOKIE}=${tokenOf(recipient)}`,
    ...talks.map((id) => `${talkCookie(id)}=1`),
    ...(last === undefined ? [] : [`${CONVERSATION_COOKIE}=${last}`]),
  ];
  return { origin: ORIGIN, cookie: cookies.join("; ") };
}

function post(path: string, body: unknown, headers: Record<string, string>): Request {
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { host: new URL(ORIGIN).host, ...headers },
    body: JSON.stringify(body),
  });
}

const deleted = (id: string, headers: Record<string, string>) => postDelete(post("/api/delete", { conversation_id: id }, headers));

/** A conversation of one turn in two versions, each with a rating, and the mark of a mail about the turn. */
async function rated(): Promise<{ id: string; places: RatedPlace[]; endS: number }> {
  modelGives(chatReply([FACT]));
  const response = await postChat(post("/api/chat", { message: "Pytanie?" }, browser("people", [])));
  assert.equal(response.status, 200);
  const { conversation_id: id } = (await response.json()) as WebAnswerPayload;
  const first = await store().loadConversation(id);
  assert.ok(first);
  const [turn] = first.turns;
  const restyled = [{ style: { ...turn.style, concise: !turn.style.concise }, answer: turn.answer, costMicroUsd: 0, seconds: null }];
  const conversation: Conversation = { ...first, turns: [{ ...turn, restyled }] };
  assert.equal(await store().saveConversation(conversation), true);

  const places = placesOf(conversation);
  assert.equal(places.length, 2);
  const endS = conversationEndS(conversation);
  for (const place of places) await store().saveRating(place, RATING, endS);
  assert.equal(await store().markNotified(id, 0, endS), true);
  return { id, places, endS };
}

async function assertKept({ id, places, endS }: Awaited<ReturnType<typeof rated>>, why: string): Promise<void> {
  assert.ok(await store().loadConversation(id), why);
  assert.deepEqual(Object.keys(await store().loadRatings(places)), places.map(placeKey), why);
  assert.equal(await store().markNotified(id, 0, endS), false, why);
}

/** The names of the cookies that a response clears; it may set none. */
function cleared(response: Response): string[] {
  return response.headers.getSetCookie().map((line) => {
    assert.match(line, /^[^=]+=; Max-Age=0; /);
    return line.slice(0, line.indexOf("="));
  });
}

test("the browser that asked deletes a conversation with all that belongs to it, and no other", async () => {
  const other = await rated();
  const mine = await rated();
  const response = await deleted(mine.id, browser("people", [other.id, mine.id]));
  assert.equal(response.status, 204);
  assert.deepEqual(cleared(response).sort(), [talkCookie(mine.id), CONVERSATION_COOKIE].sort());

  assert.equal(await store().loadConversation(mine.id), null);
  assert.deepEqual(await store().loadRatings(mine.places), {});
  assert.equal(await store().markNotified(mine.id, 0, mine.endS), true);
  const listed = [await store().listConversations(), await store().listConversationsOf("people")];
  for (const { conversations } of listed) {
    const ids = conversations.map(({ id }) => id);
    assert.deepEqual([ids.includes(mine.id), ids.includes(other.id)], [false, true]);
  }
  await assertKept(other, "the other conversation");

  // The lock is let go, and a second press finds nothing left to delete: one sent before the first was answered, and one from
  // another tab, whose browser has the cookie no more.
  for (const talks of [[other.id, mine.id], [other.id]]) {
    assert.equal((await deleted(mine.id, browser("people", talks))).status, 204);
  }
  await assertKept(other, "the other conversation after a second press");
});

test("the cookie of the last conversation stays when it names another", async () => {
  const mine = await rated();
  const last = await rated();
  const response = await deleted(mine.id, browser("people", [mine.id, last.id]));
  assert.equal(response.status, 204);
  assert.deepEqual(cleared(response), [talkCookie(mine.id)]);
  await assertKept(last, "the last conversation");
});

test("a deletion by anyone else, or of a conversation that is held, is refused and deletes nothing", async () => {
  const mine = await rated();
  const { id } = mine;
  const own = browser("people", [id]);
  const refusals: [why: string, id: string, headers: Record<string, string>, status: number][] = [
    ["another browser with the same link", id, browser("people", []), 404],
    ["the cookie of the last conversation alone", id, { ...own, cookie: `${browser("people", []).cookie}; ${CONVERSATION_COOKIE}=${id}` }, 404],
    ["another recipient in the same browser", id, browser("others", [id]), 404],
    ["a foreign origin", id, { ...own, origin: "https://elsewhere.example.com" }, 403],
    ["a program", id, { origin: ORIGIN, authorization: `Bearer ${tokenOf("people")}`, cookie: `${talkCookie(id)}=1` }, 401],
    ["an id of no right form", "c_made-up", browser("people", ["c_made-up"]), 404],
  ];
  for (const [why, wanted, headers, status] of refusals) {
    const response = await deleted(wanted, headers);
    assert.equal(response.status, status, why);
    assert.deepEqual(response.headers.getSetCookie(), [], why);
    await assertKept(mine, why);
  }
  assert.equal((await postDelete(post("/api/delete", {}, own))).status, 400);

  assert.equal(await store().lockConversation(id), true);
  const busy = await deleted(id, own);
  assert.equal(busy.status, 409);
  assert.deepEqual(busy.headers.getSetCookie(), []);
  await assertKept(mine, "a held conversation");
  await store().unlockConversation(id);
});

test("a conversation that ended before the press counts as deleted", async () => {
  const gone = newConversationId();
  const response = await deleted(gone, browser("people", [gone]));
  assert.equal(response.status, 204);
  assert.deepEqual(cleared(response).sort(), [talkCookie(gone), CONVERSATION_COOKIE].sort());
});

/** A stand-in for the database, which `answer` speaks for; the client sends its commands as a list, one command too. */
function databaseGives(answer: (command: string[]) => { result: unknown } | { error: string }): void {
  process.env.UPSTASH_REDIS_REST_URL = "https://database.example.com";
  process.env.UPSTASH_REDIS_REST_TOKEN = "a-made-up-token";
  globalThis.fetch = async (_input, init) => Response.json((JSON.parse(String(init?.body)) as string[][]).map(answer));
}

test("the database is told to delete exactly the keys of the conversation, in one command", async () => {
  const mine = await rated();
  const conversation = await store().loadConversation(mine.id);
  assert.ok(conversation);
  const [turn] = conversation.turns;

  const sent: string[][] = [];
  databaseGives((command) => {
    sent.push(command);
    return { result: 1 };
  });
  await upstashStore().deleteConversation({ ...conversation, id: "c_1", turns: [turn, { ...turn, restyled: [] }] });
  assert.equal(sent.length, 1);
  const [name, ...keys] = sent[0];
  assert.equal(name.toLowerCase(), "del");
  assert.deepEqual(keys.sort(), [
    "agent2:conversation:c_1",
    "agent2:notified:c_1:0",
    "agent2:notified:c_1:1",
    "agent2:rating:c_1:0:concise",
    "agent2:rating:c_1:0:plain",
    "agent2:rating:c_1:1:plain",
  ]);
});

test("a deletion that the database refuses is told, and the browser keeps its cookies", async () => {
  const mine = await rated();
  const record = JSON.stringify(await store().loadConversation(mine.id));
  let refusals = 0;
  databaseGives(([name, ...keys]) => {
    if (name === "get") return { result: record };
    if (name === "set") return { result: "OK" };
    // Nothing is revoked, and the lock is let go by a deletion too.
    if (name !== "del" || !keys.includes(`agent2:conversation:${mine.id}`)) return { result: 0 };
    refusals += 1;
    return { error: "ERR refused" };
  });
  delete process.env.AGENT_STORE;
  const response = await deleted(mine.id, browser("people", [mine.id])).finally(() => {
    process.env.AGENT_STORE = "memory";
  });
  assert.equal(refusals, 1);
  assert.equal(response.status, 503);
  assert.deepEqual(response.headers.getSetCookie(), []);
});
