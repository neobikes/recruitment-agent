import assert from "node:assert/strict";
import { test } from "node:test";
import { candidate } from "../candidate/index.ts";
import { locateQuote, markup, unbound } from "../lib/grounding.ts";
import type { Quote } from "../lib/types.ts";

// These hold for whichever candidate stands in `candidate/`.

const { fragments, profile } = candidate;

function standsInItsFragment(quote: Quote): void {
  assert.equal(locateQuote(fragments, quote)?.id, quote.fragment, `„${quote.quote}” is not in fragment ${quote.fragment}`);
}

test("the fragments have ids of their own, and their text is NFC with no empty line", () => {
  assert.ok(fragments.length > 0);
  assert.equal(new Set(fragments.map(({ id }) => id)).size, fragments.length);
  for (const { id, title, text } of fragments) {
    assert.equal(title, title.normalize("NFC"), `the title of fragment ${id}`);
    assert.equal(text, text.normalize("NFC"), `the text of fragment ${id}`);
    assert.ok(text.split("\n").every((line) => line.trim() !== ""), `fragment ${id} holds an empty line`);
  }
});

test("the words that add a link and those that have an English name stand in the fragments", () => {
  for (const phrase of Object.keys(profile.english)) {
    assert.ok(fragments.some(({ text }) => text.includes(phrase)), `„${phrase}” is in no fragment`);
  }
  for (const { fragment, includes } of profile.autoLinks) {
    const named = fragments.find(({ id }) => id === fragment);
    assert.ok(named?.text.includes(includes), `„${includes}” is not in fragment ${fragment}`);
  }
});

test("every line passes the quote check when it quotes itself", () => {
  const exempt = [...profile.nameForms, ...profile.companyForms, ...profile.roleForms];
  for (const { id, text } of fragments) {
    for (const line of text.split("\n")) {
      standsInItsFragment({ fragment: id, quote: line });
      const carriers = [{ text: line, language: "pl" as const }];
      assert.deepEqual(unbound(line, "pl", { carriers, nameCarriers: [], exempt }), [], line);
      assert.deepEqual(markup(line), [], line);
    }
  }
});
