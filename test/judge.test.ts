import assert from "node:assert/strict";
import { test } from "node:test";
import { judged, type JudgeCalls } from "../lib/judge.ts";
import { UpstreamFailed } from "../lib/model.ts";
import type { Reply } from "../lib/types.ts";
import { candidate } from "./fixture.ts";
import { CARRYING, estimate, fact, gap, ground, reply } from "./replies.ts";

const BENT = fact("Ada kierowała budową Magazynu roślin.", "2.1");
const RIGHT = fact("Ada pisze w Pythonie.", "3.3");
const KNOWN = gap("Nie mam informacji, czy Ada kierowała ludźmi.");
const OPEN = gap("Nie mam informacji, czy Ada zna Javę.");

/** Refuses each text that `BENT` begins, finds 4.1 for each gap on leading, and counts one for each call. */
const READING: JudgeCalls = {
  part: async ({ messages }) => {
    const isBent = String(messages[0].content).includes(BENT.text);
    return { kind: "object", value: { words: "", against: "", verdict: isBent ? "wider" : "carried" }, costMicroUsd: 1 };
  },
  gap: async ({ messages }) => {
    const isKnown = String(messages[0].content).includes("kierowała");
    const value = isKnown
      ? { line: "4.1", words: "nie prowadziła zespołu", verdict: "answered" as const }
      : { line: "", words: "", verdict: "open" as const };
    return { kind: "object", value, costMicroUsd: 1 };
  },
};

async function read(given: Reply, calls: JudgeCalls) {
  let cost = 0;
  const { reply: shown, verdicts } = await judged(given, {
    candidate,
    calls,
    onCost: async (microUsd) => {
      cost += microUsd;
    },
  });
  return { texts: shown.parts.map(({ type, text }) => [type, text]), verdicts, cost };
}

test("a fact that says more than its lines gives way to them, and a gap to the line that answers it", async () => {
  assert.deepEqual(await read(reply([BENT, RIGHT, KNOWN, OPEN]), READING), {
    texts: [
      ["fact", ground("2.1").pl],
      ["fact", RIGHT.text],
      ["fact", ground("4.1").pl],
      ["gap", OPEN.text],
    ],
    verdicts: ["judged_wider", "judged_answered"],
    cost: 4,
  });
  // A line that stands in another part is not told twice, and one that another part only rests on is told.
  const told = fact(ground("2.1").pl, "2.1");
  const both = fact("Ada kierowała budową Magazynu roślin.", "2.1", "2.4");
  assert.deepEqual((await read(reply([told, both]), READING)).texts, [["fact", told.text], ["fact", ground("2.4").pl]]);
  assert.deepEqual((await read(reply([told, BENT]), READING)).texts, [["fact", told.text]]);
  const half = fact("Ada prowadzi projekt Magazyn roślin.", "2.1");
  assert.deepEqual((await read(reply([half, BENT]), READING)).texts, [["fact", half.text], ["fact", ground("2.1").pl]]);

  const english = await read(reply([BENT], { language: "en" }), READING);
  assert.deepEqual(english.texts, [["fact", ground("2.1").en]]);
});

test("without a verdict a fact goes out as its lines, and an estimate and a gap stay", async () => {
  const late = async () => {
    throw new UpstreamFailed("call_failed");
  };
  const guess = estimate("Podobny program jest realny.", "2.4");
  const { texts, verdicts } = await read(reply([RIGHT, guess, OPEN]), { part: late, gap: late });
  assert.deepEqual(texts, [
    ["fact", ground("3.3").pl],
    ["estimate", guess.text],
    ["gap", OPEN.text],
  ]);
  assert.deepEqual(verdicts, ["judged_late"]);
});

test("an approved line word for word needs no judge", async () => {
  const line = fact(ground("2.1").pl, "2.1");
  assert.equal((await read(reply([line]), READING)).cost, 0);
  assert.deepEqual((await read(reply([line, RIGHT]), CARRYING)).texts, [["fact", line.text], ["fact", RIGHT.text]]);
});
