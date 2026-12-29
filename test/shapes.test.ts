import assert from "node:assert/strict";
import { test } from "node:test";
import { toAnswer } from "../lib/reply.ts";
import { memoryStore } from "../lib/store.ts";
import { PLAIN } from "../lib/style.ts";
import type { Conversation, Quote } from "../lib/types.ts";
import { candidate } from "./fixture.ts";

/** A conversation as it was stored before a turn had a style, a note, rewrites and the quotes of each part. */
const STORED_BEFORE = `{
  "id": "c_0123456789012345678901",
  "recipient": "test",
  "channel": "web",
  "createdAt": "2026-12-20T10:00:00.000Z",
  "turns": [
    {
      "at": "2026-12-20T10:00:00.000Z",
      "mode": "chat",
      "question": "W czym pisze?",
      "answer": {
        "status": "answered",
        "language": "pl",
        "points": ["Ada pisze w TypeScripcie i Pythonie."],
        "estimates": [],
        "missing": [],
        "notices": [],
        "sources": [
          { "id": 3, "title": "Sposób pracy", "kind": "fact", "quote": "Ada pisze w TypeScripcie i Pythonie." }
        ],
        "links": [],
        "process": null,
        "text": "Ada pisze w TypeScripcie i Pythonie."
      },
      "costMicroUsd": 100,
      "refusals": []
    }
  ],
  "costMicroUsd": 100,
  "process": null
}`;

test("a conversation stored before the new fields loads with their defaults", async () => {
  const before = JSON.parse(STORED_BEFORE) as Conversation;
  const store = memoryStore();
  await store.createConversation(before, Date.now());
  const [turn] = before.turns;
  assert.deepEqual(await store.loadConversation(before.id), {
    ...before,
    turns: [{ ...turn, answer: { ...turn.answer, grounds: null }, style: PLAIN, mind: null, restyled: [] }],
  });
});

test("a conversation of the version before keeps its fields, and a failed example is no gap about the candidate", async () => {
  const before = JSON.parse(STORED_BEFORE);
  const failed = "Nie udało mi się ułożyć tego zgodnie z moimi zasadami. Opisz proces jeszcze raz, krócej.";
  const [turn] = before.turns;
  const example = { stage: "first", from: 1 };
  const plan = { label: "Przykład", stage: "questions", reflection: null, questions: ["Kto?"], plan: null };
  before.id = "c_1123456789012345678901";
  before.process = { stage: "second", from: 1 };
  before.turns = [
    { ...turn, style: { concise: false, friendly: true } },
    { ...turn, mode: "process", example, answer: { ...turn.answer, process: plan } },
    { ...turn, mode: "process", example, answer: { ...turn.answer, status: "unknown", points: [], missing: [failed] } },
  ];
  const store = memoryStore();
  await store.createConversation(before, Date.now());
  const read = await store.loadConversation(before.id);
  assert.ok(read);
  assert.deepEqual(read.turns[0].style, { concise: false, friendly: true });
  assert.deepEqual(read.turns[1].answer.process, plan);
  assert.deepEqual([read.turns[2].answer.missing, read.turns[2].answer.notices], [[], [failed]]);

  // Saved again it still holds what the version before reads: its example, and the stage of each turn.
  await store.saveConversation(read);
  const again = JSON.parse(JSON.stringify(await store.loadConversation(before.id)));
  assert.deepEqual([again.process, again.turns[1].example], [before.process, example]);
});

test("each fact and each estimate names its own quotes among the sources", () => {
  const writes: Quote = { fragment: 3, quote: "Ada pisze w TypeScripcie i Pythonie." };
  const home: Quote = { fragment: 1, quote: "Ada mieszka w Toruniu." };
  const sixWeeks: Quote = { fragment: 2, quote: "Pierwsza wersja Magazynu roślin powstała w 6 tygodni." };
  const answer = toAnswer(
    {
      language: "pl",
      parts: [
        { type: "estimate", quotes: [sixWeeks, writes], text: "Podobny program jest realny." },
        { type: "fact", quotes: [writes], text: "Ada pisze w Pythonie." },
        { type: "gap", quotes: [], text: "Nie mam informacji, czy Ada zna Javę." },
        { type: "fact", quotes: [home, writes, home], text: "Ada mieszka w Toruniu i pisze w Pythonie." },
      ],
      notices: [],
      links: [],
    },
    { candidate, question: "", usedNotices: [] },
  );
  const quotesOf = (parts: number[][] | undefined) => parts?.map((at) => at.map((index) => answer.sources[index].quote));
  assert.deepEqual(answer.sources.map(({ quote }) => quote), [sixWeeks.quote, writes.quote, home.quote]);
  assert.deepEqual(quotesOf(answer.grounds?.points), [[writes.quote], [home.quote, writes.quote]]);
  assert.deepEqual(quotesOf(answer.grounds?.estimates), [[sixWeeks.quote, writes.quote]]);
});
