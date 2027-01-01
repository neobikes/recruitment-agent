import assert from "node:assert/strict";
import { test } from "node:test";
import { carried, type MannerState, NOTHING_SET } from "../lib/kept-manner.ts";
import { askedStyle } from "../lib/style.ts";
import type { MindNote } from "../lib/types.ts";

const ALWAYS: MindNote = { text: "mów technicznie", repeat: "always" };
const ONCE: MindNote = { text: "tylko po angielsku", repeat: "once" };

/** A conversation with „Zwięźle” on and `note` in force. */
function concise(note: MindNote | null): MannerState {
  return { style: askedStyle(true), note, draft: note ?? NOTHING_SET.draft, isCarried: false };
}

test("another conversation keeps „Zwięźle” and the note that holds always, and nothing else", () => {
  const kept = { style: askedStyle(true), note: ALWAYS, draft: ALWAYS, isCarried: true };
  const bare = { ...NOTHING_SET, style: askedStyle(true) };

  assert.deepEqual(carried(concise(ALWAYS)), kept);
  assert.deepEqual(carried(concise(ONCE)), bare);
  assert.deepEqual(carried(concise(null)), bare);

  // What was typed into the panel and never put in force.
  assert.deepEqual(carried({ ...concise(ALWAYS), draft: ONCE }), kept);
  assert.deepEqual(carried({ ...concise(null), draft: ALWAYS }), bare);

  assert.deepEqual(carried(carried(concise(ALWAYS))), kept);
  assert.deepEqual(carried(NOTHING_SET), NOTHING_SET);
});
