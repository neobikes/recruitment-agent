import assert from "node:assert/strict";
import { test } from "node:test";
import { warsawDay } from "../lib/limits.ts";
import { longDay, shortDay, talkProposal, workingDaysAfter } from "../lib/talk-days.ts";
import type { Source, TalkTexts } from "../lib/types.ts";

test("the days offered are the next three working days on the clock in Warsaw", () => {
  const offered: [readAt: string, ...days: string[]][] = [
    ["2026-12-29T17:30:00Z", "2026-12-30", "2026-12-31", "2027-01-04"],
    // The 1st and the 6th are free.
    ["2026-12-31T17:30:00Z", "2027-01-04", "2027-01-05", "2027-01-07"],
    // Half past midnight in Warsaw: there it is Tuesday the 12th already.
    ["2027-01-11T23:30:00Z", "2027-01-13", "2027-01-14", "2027-01-15"],
    ["2027-01-08T18:00:00Z", "2027-01-11", "2027-01-12", "2027-01-13"],
    ["2026-12-23T10:00:00Z", "2026-12-28", "2026-12-29", "2026-12-30"],
  ];
  for (const [readAt, ...days] of offered) assert.deepEqual(workingDaysAfter(warsawDay(new Date(readAt)), 3), days, readAt);
});

test("a day has a short name for its button and a long one for the mail", () => {
  assert.deepEqual([shortDay("2027-01-04", "pl"), shortDay("2027-01-04", "en")], ["pon. 4.01", "Mon 4 Jan"]);
  assert.deepEqual([longDay("2026-12-30", "pl"), longDay("2026-12-30", "en")], ["środa, 30 grudnia 2026", "Wednesday 30 December 2026"]);
});

test("an answer on a talk offers a program three days without an hour, and another answer offers none", () => {
  const both = (pl: string, en: string) => ({ pl, en });
  const texts: TalkTexts = {
    on: { fragment: 5, includes: "Na rozmowę" },
    heading: both("Dni, między 9 a 18:", "Days, 9 a.m. to 6 p.m.:"),
    other_day: both("inny", "another"),
    button: both("{email}", "{email}"),
    copy: both("Kopiuj", "Copy"),
    note: both("Propozycja.", "A proposal."),
    subject: both("{day}", "{day}"),
    body: both("{day}", "{day}"),
    open_question: both("{question}", "{question}"),
    closing: both("Pozdrawiam", "Best regards"),
  };
  const source: Source = { id: 5, title: "Logistyka", kind: "fact", quote: "Mail is best.", original: "Na rozmowę najlepiej mailem." };
  const details = { texts, email: "ada@example.com", language: "en", today: "2026-12-31" } as const;
  assert.deepEqual(talkProposal([source], details), {
    proposed_days: ["2027-01-04", "2027-01-05", "2027-01-07"],
    booked: false,
    email: "ada@example.com",
    note: "A proposal.",
  });
  assert.equal(talkProposal([{ ...source, original: "Ada mieszka w Toruniu." }], details), null);
  assert.equal(talkProposal([source], { ...details, texts: null }), null);
});
