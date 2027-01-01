import assert from "node:assert/strict";
import { test } from "node:test";
import { docs } from "../candidate/docs.ts";
import { candidate } from "../candidate/index.ts";
import { labelledIn } from "../lib/labels.ts";
import { languageOf } from "../lib/language.ts";
import { markup, unbound } from "../lib/grounding.ts";
import { allLines } from "../lib/lines.ts";
import { checkReply } from "../lib/reply.ts";
import { readDraft } from "../lib/draft.ts";
import type { Language } from "../lib/types.ts";
import { NOT_LAUNCHED, terms, wordsOf } from "../lib/wording.ts";

// These hold for whichever candidate stands in `candidate/`.

const { fragments, profile, topics, examples, judge } = candidate;
const lines = allLines(fragments);
const ids = lines.map(({ id }) => id);

test("the fragments and the lines have ids of their own, and each line is one paragraph in NFC in both languages", () => {
  assert.ok(lines.length > 0);
  assert.equal(new Set(fragments.map(({ id }) => id)).size, fragments.length);
  assert.equal(new Set(ids).size, ids.length);
  for (const { id, fragment, pl, en } of lines) {
    assert.match(id, new RegExp(`^${fragment}\\.[1-9][0-9]*$`));
    for (const text of [pl, en]) {
      assert.equal(text, text.normalize("NFC").trim(), id);
      assert.ok(text !== "" && !text.includes("\n"), id);
      assert.deepEqual(markup(text), [], id);
    }
  }
});

/** A line without the phrases that `profile.english` calls otherwise. */
function common(text: string): string {
  const phrases = Object.entries(profile.english).flat();
  return phrases.reduce((left, phrase) => left.replaceAll(phrase, " "), text);
}

const DENIES = {
  pl: new RegExp(terms(...wordsOf("nie nigdy wcale żad- brak- bez ani porzuc-")), "iu"),
  en: new RegExp(terms(...wordsOf("no not never none nothing without nor neither cannot abandoned \\p{L}+n't")), "iu"),
};
const denies = (text: string, language: Language): boolean =>
  DENIES[language].test(text.replace(NOT_LAUNCHED, " ").replace(/not yet launched/giu, " "));

test("the two languages of a line hold the same figures and, inside a sentence, names, and both deny or neither does", () => {
  const exempt = [...profile.nameForms, ...profile.companyForms, ...profile.roleForms];
  for (const line of lines) {
    const pl = common(line.pl);
    const en = common(line.en);
    assert.deepEqual(unbound(en, "en", { carriers: [{ text: pl, language: "pl" }], nameCarriers: [], exempt }), [], line.id);
    assert.deepEqual(unbound(pl, "pl", { carriers: [{ text: en, language: "en" }], nameCarriers: [], exempt }), [], line.id);
    assert.equal(denies(line.en, "en"), denies(line.pl, "pl"), line.id);
  }
});

test("what names a line or a phrase of the text finds it", () => {
  const polish = lines.map(({ pl }) => pl).join("\n");
  for (const phrase of Object.keys(profile.english)) assert.ok(polish.includes(phrase), `„${phrase}” is in no line`);
  for (const { fragment, includes } of profile.autoLinks) {
    assert.ok(lines.some((line) => line.fragment === fragment && line.pl.includes(includes)), `„${includes}” is not in ${fragment}`);
  }
  const named = [...profile.unfinished.map(({ line }) => line), ...judge.parts.flatMap((part) => part.lines), docs.example.line];
  for (const line of named) assert.ok(ids.includes(line), line);
  const topicIds = topics.map(({ id }) => id);
  assert.equal(new Set(topicIds).size, topicIds.length);
  for (const topic of topics) {
    assert.ok(topicIds.includes(topic.near) && topic.near !== topic.id, topic.id);
    for (const id of topic.lines) assert.ok(ids.includes(id), `${topic.id}: ${id}`);
  }
});

test("the replies the model is shown pass the checks", () => {
  for (const { question, reply } of examples) {
    assert.deepEqual(labelledIn(question), []);
    for (const id of reply.parts.flatMap((part) => part.lines)) assert.ok(ids.includes(id), id);
    const read = readDraft(reply, { question, mind: null, candidate, hasJustAsked: false });
    assert.equal(read.questionBack, reply.question_back);
    assert.deepEqual(checkReply(read, { question, asked: languageOf(question), candidate }), [], question);
  }
});
