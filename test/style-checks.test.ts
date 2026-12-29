import assert from "node:assert/strict";
import { test } from "node:test";
import { languageOf } from "../lib/language.ts";
import { checkReply } from "../lib/reply.ts";
import type { Candidate, Quote, Reply, ReplyPart } from "../lib/types.ts";
import { candidate } from "./fixture.ts";

const HOME: Quote = { fragment: 1, quote: "Ada mieszka w Toruniu." };
const NO_TEAM: Quote = { fragment: 4, quote: "Ada nie prowadziła zespołu." };
const BASICS: Quote = { fragment: 4, quote: "Ada zna Kubernetes na poziomie podstaw." };
const TYPESCRIPT: Quote = { fragment: 3, quote: "Ada pisze w TypeScripcie i Pythonie." };

const fact = (text: string, ...quotes: Quote[]): ReplyPart => ({ type: "fact", quotes, text });
const estimate = (text: string, ...quotes: Quote[]): ReplyPart => ({ type: "estimate", quotes, text });
const gap = (text: string): ReplyPart => ({ type: "gap", quotes: [], text });

/** The kinds of the failures of a reply of one part. */
function kinds(part: ReplyPart, question = "Czego nie umie?", of: Candidate = candidate): string[] {
  const asked = languageOf(question);
  const reply: Reply = { language: asked === "en" ? "en" : "pl", parts: [part], notices: [], links: [] };
  return checkReply(reply, { question, asked, candidate: of }).map(({ kind }) => kind);
}

test("„na poziomie podstaw” is said of each thing or of what is named beside it", () => {
  const line = "Kubernetes, Jenkins i Zabbix Ada zna na poziomie podstaw.";
  const basics: Candidate = {
    ...candidate,
    fragments: [...candidate.fragments, { id: 8, title: "Narzędzia", kind: "limitation", text: line }],
  };
  const quote: Quote = { fragment: 8, quote: line };
  const lost: [text: string, question?: string][] = [
    ["Jenkinsa Ada zna na poziomie podstaw, a Zabbiksa zna biegle."],
    ["Zabbiksa Ada zna biegle, a Jenkinsa na poziomie podstaw."],
    ["Jenkins: podstawy. Zabbix: biegle."],
    ["Jenkins: podstawy, Zabbix: biegle."],
    ["Podstawy testowania ma opanowane, a Jenkinsa zna biegle."],
    ["Zna Pythona na poziomie podstaw, a Jenkinsa biegle."],
    ["She knows Jenkins at a basic level and is fluent in Zabbix.", "What does she know?"],
    ["She knows Zabbix very well and Jenkins at a basic level.", "What does she know?"],
    ["Biegle zna podstawowe narzędzia: Jenkinsa i Zabbiksa."],
  ];
  for (const [text, question] of lost) {
    assert.deepEqual(kinds(fact(text, quote, TYPESCRIPT), question, basics), ["widened"], text);
  }
  const kept: [text: string, question?: string][] = [
    ["Kubernetes, Jenkins, Zabbix: podstawy."],
    ["Ada zna Jenkinsa i Zabbiksa, ale na poziomie podstaw."],
    ["Na poziomie podstaw zna Jenkinsa, a TypeScript zna z praktyki."],
    ["Zna Jenkinsa i zna Zabbiksa, oba na poziomie podstaw."],
    ["Nie zna Jenkinsa biegle, tylko na poziomie podstaw."],
    ["She knows Jenkins and Zabbix, but only the basics.", "What does she know?"],
    ["She knows Kubernetes, Jenkins and Zabbix at a basic level.", "What does she know?"],
  ];
  for (const [text, question] of kept) {
    assert.deepEqual(kinds(fact(text, quote, TYPESCRIPT), question, basics), [], text);
  }
});

test("a label that only the question holds is refused, and one of the approved text or of a plain word passes", () => {
  const docker: Candidate = {
    ...candidate,
    fragments: candidate.fragments.map((each) => ({ ...each, text: each.text.replaceAll("Kubernetes", "Jenkins") })),
  };
  const quote: Quote = { fragment: 4, quote: "Ada zna Jenkins na poziomie podstaw." };
  const refused: [text: string, question: string][] = [
    ["Kubernetes: podstawy.", "Zna Kubernetes?"],
    ["Kubernetes: podstawy.", "zna kubernetesa?"],
    ["Java: podstawy, uczy się dalej.", "Zna Javę?"],
    ["Go: podstawy.", "Zna Go?"],
    ["C#: podstawy.", "Zna C#?"],
  ];
  for (const [text, question] of refused) assert.deepEqual(kinds(fact(text, quote), question, docker), ["label"], text);

  const right: [text: string, question: string, quote: Quote][] = [
    ["Jenkins: podstawy.", "Zna Jenkinsa?", quote],
    ["Słabości: nie prowadziła jeszcze żadnego zespołu.", "Jakie ma słabości?", NO_TEAM],
    ["Location: Toruń.", "What is her location?", HOME],
    ["Praca zdalna: tak.", "Czy odpowiada jej praca zdalna?", TYPESCRIPT],
  ];
  for (const [text, question, own] of right) assert.deepEqual(kinds(fact(text, own), question, docker), [], text);
});

test("„brak” of what she has done or knows is a denial in a fact and in an estimate", () => {
  for (const text of ["Brak projektów w Pythonie.", "TypeScript: brak doświadczenia.", "Python: brak większej wiedzy."]) {
    for (const part of [fact, estimate]) {
      assert.deepEqual(kinds(part(text, TYPESCRIPT)), ["unsupported_negation"], text);
      assert.deepEqual(kinds(part(text, TYPESCRIPT, NO_TEAM)), [], text);
    }
  }
});

test("a short right line without Polish letters passes, and one that lost them does not", () => {
  const right = "TypeScript i Python: w nich Ada pisze programy, a Kubernetes zna na poziomie podstaw.";
  assert.deepEqual(kinds(fact(right, TYPESCRIPT, BASICS, NO_TEAM)), []);
  const bare = "Ada nie prowadzila zespolu, a programy pisze w TypeScripcie i Pythonie, zna tez Kubernetes: podstawy.";
  assert.deepEqual(kinds(fact(bare, NO_TEAM, TYPESCRIPT, BASICS)), ["no_polish_letters"]);
});

test("a number word in the question of a gap is read in the question's language when the answer is in another", () => {
  const text = "I have no information about work in 11 shops.";
  const question = "Czy pracowała w jedenastu sklepach?";
  const reply: Reply = { language: "en", parts: [gap(text)], notices: [], links: [] };
  assert.deepEqual(checkReply(reply, { question, asked: "en", candidate }), []);
});

test("a name of the approved text may be said in English where its quote stands, and an amount where a quote holds one", () => {
  const store: Quote = { fragment: 2, quote: "Z Magazynu roślin od 05.2024 korzystają na co dzień 3 hurtownie." };
  const line = "Pytania do programu kosztowały 0,60 USD.";
  const priced: Candidate = {
    ...candidate,
    profile: { ...candidate.profile, english: { "Magazynu roślin": "Plant Store" } },
    fragments: [...candidate.fragments, { id: 8, title: "Koszt", kind: "fact", text: line }],
  };
  const cost: Quote = { fragment: 8, quote: line };
  assert.deepEqual(kinds(fact("Three wholesalers use Plant Store.", store), "Who uses it?", priced), []);
  assert.deepEqual(kinds(fact("Ada works on Plant Store.", HOME), "Who uses it?", priced), ["unbound_name", "unbound_name"]);
  assert.deepEqual(kinds(estimate("Koszt byłby mały: pytania kosztowały 0,60 USD.", cost), "Ile by to kosztowało?", priced), []);
  assert.deepEqual(kinds(estimate("Taki program kosztowałby 0,60 USD.", HOME), "Ile by to kosztowało?", priced), [
    "unbound_figure",
    "unbound_name",
    "estimate_forbidden",
  ]);
});
