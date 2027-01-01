import assert from "node:assert/strict";
import { test } from "node:test";
import { quoteOrder } from "../lib/quotes.ts";
import type { Source } from "../lib/types.ts";

const source = (id: number): Source => ({ id, title: "Projekty", kind: "fact", quote: `zdanie ${id}` });

test("the quotes of the facts come before those of the estimates, each once, and an answer without its grounds keeps its order", () => {
  const sources = [source(1), source(2), source(3)];
  // The model wrote a fact, an estimate and a fact.
  assert.deepEqual(quoteOrder({ sources, grounds: { points: [[0], [2, 0]], estimates: [[1]] }, order: null }), [0, 2, 1]);
  assert.deepEqual(quoteOrder({ sources, grounds: null, order: null }), [0, 1, 2]);
});
