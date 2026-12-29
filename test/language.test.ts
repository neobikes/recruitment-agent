import assert from "node:assert/strict";
import { test } from "node:test";
import { holdsBareWord, lacksPolishLetters, languageAsked, languageOf } from "../lib/language.ts";

test("short Polish and English questions are told apart", () => {
  for (const question of ["Kim jesteś?", "Gdzie mieszka?", "Czego nie umie?", "Jak pracuje z agentami AI?", "Ile ma lat?"]) {
    assert.equal(languageOf(question), "pl", question);
  }
  for (const question of ["Who are you?", "Where does she live?", "What can't she do?", "Is she available now?"]) {
    assert.equal(languageOf(question), "en", question);
  }
});

test("a note asks for a language, only speaks of one, or speaks of none", () => {
  const notes: [note: string, asked: ReturnType<typeof languageAsked>][] = [
    ["odpowiadaj po angielsku", "en"],
    ["jestem CTO, mów po polsku", "pl"],
    ["szukamy kogoś ze znajomością niemieckiego i angielskiego", "unknown"],
    ["nie znam polskiego", "unknown"],
    ["I don't speak Polish", "unknown"],
    ["jestem CTO, mów technicznie", null],
  ];
  for (const [note, asked] of notes) assert.equal(languageAsked(note), asked, note);
});

test("a text with no sign of either language is unknown", () => {
  assert.equal(languageOf("AWS?"), "unknown");
});

test("a Polish name does not make an English question Polish", () => {
  assert.equal(languageOf("What does Ada Przykładowa do best?"), "en");
  assert.notEqual(languageOf("Summarize Ada Przykładowa's skills"), "pl");
});

test("a hyphenated English term does not make a Polish line English", () => {
  assert.equal(languageOf("Workflow Ady: automatyzacje, testy na prawdziwych przypadkach, state-of-the-art."), "pl");
});

test("a Polish text without a single Polish letter is found", () => {
  const bare = "Ada nie prowadzila zespolu, a Kubernetes zna na poziomie podstaw i dopiero sie go uczy.";
  assert.equal(languageOf(bare), "pl");
  assert.equal(lacksPolishLetters(bare), true);
  assert.equal(lacksPolishLetters(bare.replace("zespolu", "zespołu")), false);
  assert.equal(lacksPolishLetters("Ada mieszka w Toruniu."), false);
});

test("a word written without its Polish letters is found by the text that has them", () => {
  const known = ["Ada nie prowadziła zespołu."];
  assert.equal(holdsBareWord("Ada nie prowadzila zespolu.", known), true);
  assert.equal(holdsBareWord("Ada nie prowadziła zespołu.", known), false);
  assert.equal(holdsBareWord("TypeScript i Python: podstawy.", known), false);
  // A word that the text itself also writes without them is right either way.
  assert.equal(holdsBareWord("Sad i las.", ["Sąd i sad."]), false);
});
