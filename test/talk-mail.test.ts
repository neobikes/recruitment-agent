import assert from "node:assert/strict";
import { test } from "node:test";
import { talkMail } from "../lib/mail-link.ts";
import { toAnswer } from "../lib/reply.ts";
import { memoryStore } from "../lib/store.ts";
import { PLAIN } from "../lib/style.ts";
import type { TalkTexts } from "../lib/types.ts";
import { candidate } from "./fixture.ts";
import { fact, gap, reply } from "./replies.ts";

const TEXTS: TalkTexts = {
  on: { fragment: 5, includes: "Na rozmowę" },
  heading: { pl: "Dni:", en: "Days:" },
  other_day: { pl: "inny dzień", en: "another day" },
  button: { pl: "Zaproponuj: {email}", en: "Propose: {email}" },
  copy: { pl: "Kopiuj", en: "Copy" },
  note: { pl: "Propozycja.", en: "A proposal." },
  subject: { pl: "Rozmowa: {day}", en: "Interview: {day}" },
  body: { pl: "Dzień dobry,\nproponuję: {day}, godzina: …", en: "Hello,\nI propose: {day}, at …" },
  open_question: { pl: "Asystent nie wiedział: „{question}”", en: "The assistant didn't know: “{question}”" },
  closing: { pl: "Pozdrawiam", en: "Best regards" },
};
const EMAIL = "ada@example.com";

/** What a mail program reads in the link. */
function read(href: string): string[] {
  const [, subject, body] = /^mailto:ada@example\.com\?subject=([^&?#]*)&body=([^&?#]*)$/.exec(href) ?? assert.fail(href);
  return [decodeURIComponent(subject), decodeURIComponent(body)];
}

test("the mail names the chosen day in its subject and its body, and is copied whole", () => {
  const { href, text } = talkMail(TEXTS, { email: EMAIL, day: "2026-12-30", open: null, language: "pl" });
  const [subject, body] = ["Rozmowa: środa, 30 grudnia 2026", "Dzień dobry,\nproponuję: środa, 30 grudnia 2026, godzina: …\nPozdrawiam"];
  assert.deepEqual(read(href), [subject, body.replaceAll("\n", "\r\n")]);
  assert.equal(text, `${EMAIL}\n${subject}\n\n${body}`);
});

test("another day is left open, and what the assistant did not know goes along, cut where the link would be too long", () => {
  const other = talkMail(TEXTS, { email: EMAIL, day: null, open: "zna $& Kotlin?", language: "pl" });
  assert.deepEqual(read(other.href), ["Rozmowa: …", "Dzień dobry,\r\nproponuję: …, godzina: …\r\nAsystent nie wiedział: „zna $& Kotlin?”\r\nPozdrawiam"]);
  const long = talkMail(TEXTS, { email: EMAIL, day: null, open: "ą".repeat(2000), language: "en" });
  assert.ok(long.href.length <= 1900 && read(long.href)[1].endsWith("ą…”\r\nBest regards"), long.href.slice(-80));
  assert.ok(long.text.includes(`“${"ą".repeat(2000)}”`), "the copy holds the whole question");
});

test("an answer keeps the visitor's words for what its gaps leave open, and so does its record", async () => {
  const question = "Od kiedy może zacząć i czy zna Kotlin?";
  const asks = ["Od kiedy może zacząć", "czy zna Kotlin?"].map((words) => ({ words, kind: "plain" as const, label: null }));
  const given = reply([fact("Po miesięcznym wypowiedzeniu.", "5.1"), { ...gap("Nie mam informacji, czy Ada zna Kotlin."), answers: [1] }], { asks });
  const answer = toAnswer(given, { candidate, question, usedNotices: [] });
  assert.deepEqual(answer.open, ["czy zna Kotlin?"]);
  assert.equal("open" in toAnswer(reply([fact("Po miesięcznym wypowiedzeniu.", "5.1")]), { candidate, question, usedNotices: [] }), false);

  const at = "2026-12-20T10:00:00.000Z";
  const turn = { at, mode: "chat" as const, question, style: PLAIN, mind: null, answer, restyled: [], costMicroUsd: 1, seconds: null, refusals: [] };
  const conversation = { id: "c_3123456789012345678901", recipient: "test", channel: "web" as const, createdAt: at, turns: [turn], costMicroUsd: 1 };
  const store = memoryStore();
  await store.createConversation(conversation, Date.now());
  assert.deepEqual((await store.loadConversation(conversation.id))?.turns[0].answer.open, ["czy zna Kotlin?"]);
});
