import assert from "node:assert/strict";
import { test } from "node:test";
import { beginningsOf, joined, linesOf, placeAt, sentenceAt } from "../lib/voice-lines.ts";

function bodyOf(chunks: readonly Uint8Array[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
}

test("a line is read whole wherever its bytes are cut", async () => {
  const lines = ['{"a":"żółw"}', '{"b":2}', '{"c":3}'];
  const bytes = new TextEncoder().encode(`${lines[0]}\n\n${lines[1]}\n${lines[2]}`);
  for (let cut = 0; cut <= bytes.length; cut += 1) {
    const read = await Array.fromAsync(linesOf(bodyOf([bytes.slice(0, cut), bytes.slice(cut)])));
    assert.deepEqual(read, lines);
  }
});

test("the beginnings of the sentences are found in the times of the characters, however these are cut", () => {
  const sentences = ["Raz 🌱 dwa.", "Trzy.", "Cztery."];
  const times = [...joined(sentences)].map((_, at) => at / 10);
  const expected = [0, 1.1, 1.7];
  for (const size of [1, 5, 11, 100]) {
    const beginnings = beginningsOf(sentences);
    const begins: number[] = [];
    for (let at = 0; at < times.length; at += size) {
      assert.equal(beginnings.haveAllBegun(), begins.length === 3);
      begins.push(...beginnings.take(times.slice(at, at + size)));
    }
    assert.deepEqual(begins, expected);
    assert.equal(beginnings.haveAllBegun(), true);
  }
});

test("the place in the sound waits for a piece that comes late, and the sentence with it", () => {
  const queue = [
    { at: 10, from: 0, seconds: 2 },
    { at: 12, from: 2, seconds: 1 },
    // Two seconds late.
    { at: 15, from: 3, seconds: 4 },
  ];
  const begins = [0.1, 2.5, 3.5];
  assert.equal(placeAt(queue, 9), null);
  for (const [now, place, sentence] of [
    [10, 0, 0],
    [12.5, 2.5, 1],
    [14, 3, 1],
    [15.25, 3.25, 1],
    [16, 4, 2],
    [30, 7, 2],
  ]) {
    assert.equal(placeAt(queue, now), place);
    assert.equal(sentenceAt(begins, place), sentence);
  }
});
