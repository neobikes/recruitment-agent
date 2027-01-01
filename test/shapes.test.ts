import assert from "node:assert/strict";
import { test } from "node:test";
import { toAnswer } from "../lib/reply.ts";
import { memoryStore } from "../lib/store.ts";
import { PLAIN } from "../lib/style.ts";
import type { Conversation } from "../lib/types.ts";
import { candidate } from "./fixture.ts";
import { estimate, fact, gap, ground, reply } from "./replies.ts";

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
    turns: [{ ...turn, answer: { ...turn.answer, opening: [], question_back: null, order: null, next: null, grounds: null }, style: PLAIN, mind: null, restyled: [], seconds: null }],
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
  const [writes, home, sixWeeks] = ["3.3", "1.2", "2.4"].map((id) => ground(id).pl);
  const answer = toAnswer(
    reply([
      estimate("Podobny program jest realny.", "2.4", "3.3"),
      fact("Ada pisze w Pythonie.", "3.3"),
      gap("Nie mam informacji, czy Ada zna Javę."),
      fact("Ada mieszka w Toruniu i pisze w Pythonie.", "1.2", "3.3", "1.2"),
    ]),
    { candidate, question: "", usedNotices: [] },
  );
  const quotesOf = (parts: number[][] | undefined) => parts?.map((at) => at.map((index) => answer.sources[index].quote));
  assert.deepEqual(answer.sources.map(({ quote }) => quote), [sixWeeks, writes, home]);
  assert.deepEqual(quotesOf(answer.grounds?.points), [[writes], [home, writes]]);
  assert.deepEqual(quotesOf(answer.grounds?.estimates), [[sixWeeks, writes]]);
});

test("a conversation is stored with every field of its answers", async () => {
  const before = JSON.parse(STORED_BEFORE) as Conversation;
  const [turn] = before.turns;
  const question = "a) W czym pisze? b) Zna Javę?";
  const asks = ["W czym pisze?", "Zna Javę?"].map((words, at) => ({ words, kind: "plain" as const, label: at === 0 ? "a)" : "b)" }));
  const given = reply([fact("In Python.", "3.3"), { ...gap("I have no information about Java."), answers: [1] }], {
    language: "en",
    isOther: true,
    asks: [...asks, { words: "Zapytaj mnie.", kind: "ask_me", label: null }],
    questionBack: "What do you need?",
  });
  const answer = { ...toAnswer(given, { candidate, question, usedNotices: [] }), next: ["work"] };
  assert.ok(answer.opening.length > 0 && answer.order !== null && answer.question_back !== null && answer.sources[0].original);
  const restyled = [{ style: { ...PLAIN, concise: true }, answer, costMicroUsd: 40, seconds: 2.4 }];
  const full = {
    ...before,
    id: "c_2123456789012345678901",
    turns: [{ ...turn, answer, style: PLAIN, mind: null, restyled, seconds: 4.1 }],
  };
  const store = memoryStore();
  await store.createConversation(full, Date.now());
  assert.deepEqual(await store.loadConversation(full.id), full);
});
