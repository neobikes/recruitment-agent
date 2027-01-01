import assert from "node:assert/strict";
import { test } from "node:test";
import type { AnswerPayload } from "../lib/types.ts";
import { type Expect, judge } from "../scripts/eval.mts";
import { candidate } from "./fixture.ts";
import { ground } from "./replies.ts";

const ANSWER: AnswerPayload = {
  status: "answered",
  text: "She writes in Python.",
  sources: [
    { id: 3, title: "The way she works", quote: ground("3.3").en ?? "", original: ground("3.3").pl },
    { id: 1, title: "Kim jest Ada", quote: ground("1.2").pl },
  ],
  conversation_id: "c_1",
  language: "en",
  missing: [],
  estimate: null,
  links: [],
  ai_generated: true,
};

function judged(expect: Expect): string[] {
  return judge({ id: "a-case", set: "a-set", language: "en", turns: [{ message: "What does she write in?" }], expect }, [ANSWER], candidate);
}

test("a case names the lines an answer has to quote, all of them or one of them, in either language", () => {
  assert.deepEqual(judged({ quotesAll: ["3.3", "1.2"], quotesAny: ["4.1", "3.3"] }), []);
  assert.deepEqual(judged({ quotesAll: ["3.3", "4.1"] }), ["answer 1: the line 4.1 is not quoted"]);
  assert.deepEqual(judged({ quotesAny: ["4.1", "4.2"] }), ["answer 1: none of the lines 4.1, 4.2 is quoted"]);
  assert.throws(() => judged({ quotesAny: ["9.9"] }), /no line 9\.9/);
});
