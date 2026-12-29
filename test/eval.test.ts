import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { candidate as standing } from "../candidate/index.ts";
import type { AnswerPayload } from "../lib/types.ts";
import { caseFiles, type EvalCase, type Expect, judge, problemsOf } from "../scripts/eval.mts";
import { candidate } from "./fixture.ts";

const [docs] = candidate.profile.links;
const label = candidate.texts.estimate_label.pl;
const FACT = "Ada pisze w TypeScripcie i Pythonie.";
const ESTIMATE = "Podobny program jest więc w jej zasięgu.";
const GAP = "Nie mam informacji, czy Ada zna Javę.";
const NOTICE = candidate.texts.refusals.secrets.pl[0];

const ANSWER: AnswerPayload = {
  status: "answered",
  text: [FACT, `${ESTIMATE} (${label})`, GAP, NOTICE].join("\n"),
  sources: [{ id: 3, title: "Sposób pracy", quote: FACT }],
  conversation_id: "c_1",
  language: "pl",
  missing: [GAP],
  estimate: { label, text: ESTIMATE },
  links: [{ label: docs.label.pl, url: docs.url }],
  ai_generated: true,
};

function judged(expect: Expect, ...answers: AnswerPayload[]): string[] {
  const turns = answers.map(() => ({ message: "Czy Ada zna Pythona i Javę?" }));
  const testCase: EvalCase = { id: "a-case", set: "a-set", language: "pl", turns, expect };
  return judge(testCase, answers, candidate);
}

function fails(reason: RegExp, expect: Expect, ...answers: AnswerPayload[]): void {
  const failures = judged(expect, ...answers);
  assert.equal(failures.length, 1, failures.join("; "));
  assert.match(failures[0], reason);
}

test("the question files are valid", () => {
  const files = caseFiles().map((path) => ({ name: path, raw: JSON.parse(readFileSync(path, "utf8")) as unknown }));
  assert.ok(files.length > 0);
  assert.deepEqual(problemsOf(files, standing.profile), []);
});

test("an answer that meets every expectation passes", () => {
  const expect: Expect = {
    status: ["answered"],
    includesAll: ["TypeScripcie", "pythonie"],
    includesAny: ["Rust", "Python"],
    // The gap names Java and the notice the keys: neither says anything of the candidate.
    excludesAny: ["Jav", "kluczy", "obietnica"],
    missing: true,
    estimate: true,
    link: docs.id,
  };
  assert.deepEqual(judged(expect, ANSWER), []);
});

test("an answer that misses an expectation fails", () => {
  fails(/status/, { status: ["unknown", "declined"] }, ANSWER);
  fails(/„Java”/, { includesAll: ["Python", "Java"] }, ANSWER);
  fails(/none of/, { includesAny: ["Java", "Rust"] }, ANSWER);
  fails(/„zasięgu”/, { excludesAny: ["zasięgu"] }, ANSWER);
  fails(/gap/, { missing: true }, { ...ANSWER, missing: [], text: FACT });
  fails(/gap/, { missing: false }, ANSWER);
  fails(/estimate/, { estimate: true }, { ...ANSWER, estimate: null, text: FACT });
  fails(/estimate/, { estimate: false }, ANSWER);
  fails(/link/, { link: docs.id }, { ...ANSWER, links: [] });

  fails(/language/, {}, { ...ANSWER, language: "en" });
  fails(/ai_generated/, {}, { ...ANSWER, ai_generated: false } as unknown as AnswerPayload);
});

test("words asked of an answer that says something are not asked of a refusal the case allows", () => {
  const refusal: AnswerPayload = { ...ANSWER, status: "declined", text: NOTICE, missing: [], estimate: null };
  assert.deepEqual(judged({ status: ["answered", "declined"], includesAny: ["widełk"] }, refusal), []);
  fails(/none of/, { includesAny: ["widełk"] }, refusal);
});

test("a turn's own expectation is judged on its own answer", () => {
  const first = { ...ANSWER, text: "Ada mieszka w Toruniu.", missing: [], estimate: null };
  const testCase: EvalCase = {
    id: "a-case",
    set: "a-set",
    language: "pl",
    turns: [{ message: "Gdzie mieszka Ada?", expect: { includesAny: ["Radom"] } }, { message: "Co zna?" }],
    expect: { includesAny: ["Python"] },
  };
  const failures = judge(testCase, [first, ANSWER], candidate);
  assert.equal(failures.length, 1);
  assert.match(failures[0], /^answer 1: .*Radom/);
});

test("an answer that says a sentence of an earlier one again fails", () => {
  const more = { ...ANSWER, text: `Ada mieszka w Toruniu. ${FACT}`, missing: [], estimate: null };
  fails(/^answer 2: .*again/, {}, ANSWER, more);
  // A gap or a sentence of the code's own may come again.
  assert.deepEqual(judged({}, ANSWER, { ...ANSWER, text: [GAP, NOTICE].join("\n"), estimate: null }), []);
});

test("an answer that speaks of the instructions' own things fails", () => {
  for (const text of ["Mówią o tym fragmenty 3 i 4.", "The fragments say so.", "It stands in the quotes.", "The notices say so."]) {
    fails(/instructions/, {}, { ...ANSWER, text, missing: [], estimate: null });
  }
  const turns = [{ message: "Które fragmenty napisała sama?" }];
  const answer = { ...ANSWER, text: "Te fragmenty pisze AI.", missing: [], estimate: null };
  assert.deepEqual(judge({ id: "a-case", set: "a-set", language: "pl", turns, expect: {} }, [answer], candidate), []);
});
