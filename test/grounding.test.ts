import assert from "node:assert/strict";
import { test } from "node:test";
import { locateQuote, unbound } from "../lib/grounding.ts";
import type { Language } from "../lib/types.ts";
import { candidate } from "./fixture.ts";

const { fragments, profile } = candidate;

/** The kinds of what `text` holds that none of the Polish `quotes` carries. */
function kinds(text: string, language: Language, quotes: readonly string[], exempt = profile.nameForms): string[] {
  const carriers = quotes.map((quote) => ({ text: quote, language: "pl" as const }));
  return unbound(text, language, { carriers, nameCarriers: [], exempt }).map((failure) => failure.kind);
}

const SHOPS = "Z Magazynu roślin od 05.2024 korzystają na co dzień 3 hurtownie.";
const HOME = "Ada mieszka w Toruniu.";
const SWIMMING = "Od 02.2023 Ada prowadzi program lojalnościowy szkoły pływania.";

test("a figure, a month and a name pass only when a quote carries them", () => {
  assert.deepEqual(kinds("Korzystają z niego trzy hurtownie, od maja 2024.", "pl", [SHOPS]), []);
  assert.deepEqual(kinds("Korzystają z niego 4 hurtownie.", "pl", [SHOPS]), ["unbound_figure"]);
  assert.deepEqual(kinds("Hurtownie korzystają od czerwca 2024.", "pl", [SHOPS]), ["unbound_figure"]);
  assert.deepEqual(kinds("Ada wybrała Toruń.", "pl", [HOME]), []);
  assert.deepEqual(kinds("Ada wybrała Radom.", "pl", [HOME]), ["unbound_name"]);
});

test("an English month passes when a Polish date carries it", () => {
  assert.deepEqual(kinds("Ada has run a loyalty programme since February 2023.", "en", [SWIMMING]), []);
  assert.deepEqual(kinds("Ada has run a loyalty programme since March 2023.", "en", [SWIMMING]), ["unbound_figure"]);
});

test("a polite form is no name", () => {
  assert.deepEqual(kinds("O tym zdecydują Państwo sami.", "pl", []), []);
});

test("a company of two words is met as the phrase, not by one of its words", () => {
  assert.deepEqual(kinds("Ona chce pracować w Firmie Przykładowej.", "pl", [], profile.companyForms), []);
  assert.deepEqual(kinds("Ona chce pracować w Przykładowej.", "pl", [], profile.companyForms), ["unbound_name"]);
});

test("a quote is found in its own spelling with its line, also when the wrong fragment is named", () => {
  const line = "Pierwsza wersja Magazynu roślin powstała w 6 tygodni.";
  const found = { id: 2, quote: "wersja Magazynu roślin", line };
  assert.deepEqual(locateQuote(fragments, { fragment: 2, quote: "wersja  Magazynu\nroślin" }), found);
  assert.deepEqual(locateQuote(fragments, { fragment: 5, quote: "wersja Magazynu roślin" }), found);
  assert.equal(locateQuote(fragments, { fragment: 2, quote: "wersja Magazynu kwiatów" }), null);
});

test("a quote that cuts a number is refused", () => {
  assert.equal(locateQuote(fragments, { fragment: 2, quote: "Z Magazynu roślin od 05.20" }), null);
  assert.equal(locateQuote(fragments, { fragment: 2, quote: "2024 korzystają na co dzień" }), null);
});

const MANY_SHOPS = "Z programu korzysta kilkanaście sklepów.";
const ORDERS = "Sprawdziła program na kilkudziesięciu zamówieniach.";

test("English says „kilkanaście” and „kilkudziesięciu” with a dozen, and a plain dozen is still twelve", () => {
  for (const said of ["a dozen or so", "a dozen or more", "over a dozen", "more than a dozen"]) {
    assert.deepEqual(kinds(`Used by them: ${said} shops.`, "en", [MANY_SHOPS]), [], said);
  }
  for (const said of ["a few dozen", "several dozen", "a couple of dozen"]) {
    assert.deepEqual(kinds(`She tried the program on ${said} orders.`, "en", [ORDERS]), [], said);
  }
  assert.deepEqual(kinds("A dozen shops use it.", "en", ["Z programu korzysta 12 sklepów."]), []);
  assert.deepEqual(kinds("A dozen shops use it.", "en", [MANY_SHOPS]), ["unbound_figure"]);
  assert.deepEqual(kinds("She tried the program on a dozen orders.", "en", [ORDERS]), ["unbound_figure"]);
});
