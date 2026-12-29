import assert from "node:assert/strict";
import { test } from "node:test";
import { CONVERSATION_TTL_S } from "../lib/limits.ts";
import { upstashStore } from "../lib/store.ts";
import type { Conversation } from "../lib/types.ts";

// What the store in production is told: every other test runs on the one in memory. The database is a stand-in.

/** The commands sent, and the store; `give` answers each command. */
function database(give: (command: string[]) => unknown) {
  process.env.UPSTASH_REDIS_REST_URL = "https://database.example.com";
  process.env.UPSTASH_REDIS_REST_TOKEN = "a-made-up-token";
  const commands: string[][] = [];
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as unknown[] | unknown[][];
    const isMany = Array.isArray(body[0]);
    const results = ((isMany ? body : [body]) as unknown[][]).map((command) => {
      const sent = command.map(String);
      commands.push(sent);
      return { result: give(sent) };
    });
    return Response.json(isMany ? results : results[0]);
  };
  return { store: upstashStore(), sent: () => commands.splice(0) };
}

const isWrite = ([name]: string[]) => name.toLowerCase() === "set";

test("a conversation joins its recipient's own list, and that list alone is read for the recipient", async () => {
  const { store, sent } = database((command) => (isWrite(command) ? "OK" : command[0].toLowerCase() === "zrange" ? [] : 1));
  const now = Date.now();
  const conversation: Conversation = {
    id: "c_1",
    recipient: "people",
    channel: "web",
    createdAt: new Date(now).toISOString(),
    turns: [],
    costMicroUsd: 0,
  };
  await store.createConversation(conversation, now);
  const own = sent().filter((command) => command[1] === "agent2:conversations:people");
  assert.deepEqual(own.map((command) => command.join(" ").toLowerCase()), [
    `zadd agent2:conversations:people ${now} c_1`,
    `zremrangebyscore agent2:conversations:people 0 ${now - CONVERSATION_TTL_S * 1000}`,
    `expire agent2:conversations:people ${CONVERSATION_TTL_S}`,
  ]);

  await store.listConversationsOf("people");
  assert.deepEqual(sent().map(([, key]) => key), ["agent2:conversations:people"]);
});

test("a rating is written to end at the second it is given, and a mark of a mail is set only where there is none", async () => {
  const held = new Set<string>();
  const { store, sent } = database((command) => {
    if (!isWrite(command)) return 1;
    const isRefused = held.has(command[1]) && command.some((word) => word.toLowerCase() === "nx");
    held.add(command[1]);
    return isRefused ? null : "OK";
  });
  const endS = 2_000_000_000;
  const place = { conversationId: "c_1", turn: 2, style: "concise" } as const;
  const rating = { thumb: "down", comment: null, at: "2026-03-14T10:05:00Z" } as const;
  await store.saveRating(place, rating, endS);
  await store.deleteRating(place);
  assert.deepEqual(sent().map((command) => command.map((word, at) => (at === 1 || at === 2 ? word : word.toLowerCase()))), [
    ["set", "agent2:rating:c_1:2:concise", JSON.stringify(rating), "exat", String(endS)],
    ["del", "agent2:rating:c_1:2:concise"],
  ]);

  const mark = () => store.markNotified("c_1", 2, endS);
  const markDay = () => store.markDayNotified("people", "2026-03-14");
  assert.deepEqual([await mark(), await mark(), await markDay(), await markDay()], [true, false, true, false]);
  const [turn, , day] = sent().map((command) => command.join(" ").toLowerCase());
  assert.match(turn, new RegExp(`^set agent2:notified:c_1:2 1 .*exat ${endS}`));
  assert.match(day, /^set agent2:notified-day:people:2026-03-14 1 .*ex 172800/);
});
