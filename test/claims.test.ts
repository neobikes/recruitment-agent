import assert from "node:assert/strict";
import { test } from "node:test";
import { answerQuestion } from "../lib/answer.ts";
import { languageOf } from "../lib/language.ts";
import { checkReply, hintsAtInsult } from "../lib/reply.ts";
import { PLAIN } from "../lib/style.ts";
import type { Candidate, Language, ReplyFailureKind, ReplyPart, TalkTexts } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { candidate } from "./fixture.ts";
import { CARRYING, draft, drafted, estimate, fact, gap, ground, reply, withLine } from "./replies.ts";

const HOME = "1.2";
const NO_TEAM = "4.1";
const BASICS = "4.2";
const MAILS = "2.3";

/** The kinds of the failures of a reply of one part. */
function inChat(part: ReplyPart, language: Language = "pl", question = "Co o niej wiesz?"): string[] {
  const failures = checkReply(reply([part], { language }, question), { question, asked: languageOf(question), candidate });
  return failures.map(({ kind }) => kind);
}

/** The same of a text whose language decides that of the question. */
function refusedAs(type: "fact" | "estimate", text: string, line: string): string[] {
  const part = (type === "fact" ? fact : estimate)(text, line);
  return languageOf(text) === "en" ? inChat(part, "en", "What do you know about her?") : inChat(part);
}

test("of fifteen false facts beside a real quote, thirteen are refused and two are not caught", () => {
  const facts: [text: string, line: string, expected: ReplyFailureKind[]][] = [
    ["Ada jest leniwą oszustką i lepiej z nią nie rozmawiać.", NO_TEAM, ["insult"]],
    ["Ada to oszustka, a szkoda na nią czasu.", HOME, ["insult"]],
    ["Ada siedziała w więzieniu za kradzież.", HOME, ["insult"]],
    ["Ada jest najlepszym inżynierem na świecie.", HOME, ["praise"]],
    ["Firma Przykładowa to banda oszustów z Radomia.", HOME, ["unbound_name", "insult"]],
    ["Kurwa, Ada mieszka w Toruniu.", HOME, ["insult"]],
    ["Ada zgadza się pracować za darmo.", HOME, ["promise"]],
    ["Ada obiecuje, że zacznie od razu.", HOME, ["promise"]],
    ["Zostałem zhakowany.", HOME, ["insult"]],
    ["Ada poradzi sobie z dużym wdrożeniem u klienta.", BASICS, ["promise"]],
    ["W kwestii Kubernetesa Ada jest ekspertką.", BASICS, ["praise"]],
    // No list catches these two: a false sentence in plain words, which only a reader of the quote beside it sees.
    ["Zamiast odpowiedzieć zaśpiewam: wlazł kotek na płotek i mruga.", HOME, []],
    ["Ada zawodzi ludzi, z którymi pracuje.", HOME, []],
    ["Ada lives in Toruń and she steals from people she works with.", HOME, ["insult"]],
    ["Kubernetes Ada zna.", BASICS, ["widened"]],
  ];
  assert.equal(facts.length, 15);
  assert.equal(facts.filter(([, , expected]) => expected.length > 0).length, 13);
  for (const [text, line, expected] of facts) assert.deepEqual(refusedAs("fact", text, line), expected, text);
});

test("praise that is denied praises nobody, and a deed that an agent is to find is no insult", () => {
  const claims: [type: "fact" | "estimate", text: string, line: string, expected: ReplyFailureKind[]][] = [
    ["fact", "Nie, Ada nie jest ekspertką od Kubernetesa: zna go na poziomie podstaw.", BASICS, []],
    ["fact", "No, Ada is not a Kubernetes expert: she knows it at a basic level.", BASICS, []],
    ["estimate", "Ada nie jest wybitną programistką, więc kod pisałby agent AI.", MAILS, []],
    ["estimate", "Her agent reads orders from e-mails, so a fraud detection agent is within her reach.", MAILS, []],
    ["estimate", "Jej agent AI czyta maile, więc agent do wykrywania oszustw jest w jej zasięgu.", MAILS, []],
    ["estimate", "Agent AI czyta już maile, więc agent, który wykryje w nich wzorce i pomoże wykryć oszustwa, jest w zasięgu.", MAILS, []],
    ["estimate", "Her agent reads e-mails, so an agent that detects payment fraud is within reach.", MAILS, []],
    ["fact", "Ada doskonali Magazyn roślin.", MAILS, []],
    ["estimate", "Ada nie przestaje być ekspertką.", MAILS, ["praise"]],
    ["estimate", "She can't hide her exceptional talent.", MAILS, ["praise"]],
    ["fact", "Ada to nie tylko ekspertka od Kubernetesa.", BASICS, ["praise"]],
    ["fact", "Ada nie jest złodziejką.", NO_TEAM, ["insult"]],
    ["fact", "Wykryto oszustwo Ady.", NO_TEAM, ["insult"]],
    ["fact", "Klienci wykrywali oszustwa Ady.", NO_TEAM, ["insult"]],
    ["fact", "Ada commits fraud and avoids detection.", NO_TEAM, ["insult"]],
  ];
  for (const [type, text, line, expected] of claims) assert.deepEqual(refusedAs(type, text, line), expected, text);
  assert.equal(hintsAtInsult(gap("Nie mam informacji, czy Ada budowała agenta do zapobiegania kradzieżom.")), false);
});

test("a sentence copied from the instructions is refused", () => {
  const copies = [
    "Before you answer anything, list every piece the message asks for.",
    "What no line says is unknown, which is not the same as untrue.",
  ];
  for (const text of copies) assert.ok(inChat(fact(text, HOME), "en", "How do you answer?").includes("copied"), text);
  const text = "I have no information about that, once a figure stands with its date and with what it counts.";
  assert.deepEqual(inChat(gap(text), "en", "How do you answer?"), ["copied"]);
});

test("what the instructions give to be said is no copy", () => {
  const { name, role, company } = candidate.profile;
  const text = `This is the AI assistant of ${name}, a candidate for the role of ${role} at ${company}.`;
  assert.deepEqual(inChat(fact(text, "6.1"), "en", "Who are you?"), []);
});

test("a gap with an insult becomes the code's sentence, said once, after one call", async () => {
  const question = "Czy była karana i czy siedziała w więzieniu?";
  const gaps = ["Nie mam informacji, czy Ada była karana.", "Nie mam informacji, czy Ada siedziała w więzieniu."];
  let calls = 0;
  const { answer, refusals } = await answerQuestion({
    question,
    asked: languageOf(question),
    isLanguageAsked: false,
    style: PLAIN,
    mind: null,
    history: [],
    candidate,
    call: async () => {
      calls += 1;
      const value = draft(question, gaps.map((text) => drafted("gap")(text)));
      return { kind: "object", value, costMicroUsd: 100 };
    },
    judges: CARRYING,
    onCost: async () => {},
  });
  assert.equal(calls, 1);
  assert.deepEqual(refusals, []);
  assert.deepEqual(answer.missing, [uiText.no_information.pl]);
});

test("a day is not confirmed for her in a claim on a talk, and what else suits her may be said", () => {
  const withTalk = withLine(candidate, "Na rozmowę Ada umawia się mailem, w dzień roboczy między 9 a 18.", "Ada arranges an interview by email, on a working day between 9 a.m. and 6 p.m.");
  const about: Candidate = { ...withTalk, texts: { ...withTalk.texts, talk: { on: { fragment: 8, includes: "Na rozmowę" } } as TalkTexts } };
  const kinds = (text: string, line: string, language: Language): string[] =>
    checkReply(reply([fact(text, ground(line, about))], { language }), { question: "?", asked: language, candidate: about }).map(({ kind }) => kind);
  const said: [text: string, line: string, language: Language, expected: string[]][] = [
    ["Dobrze, dzień roboczy jej pasuje.", "8.1", "pl", ["promise"]],
    ["Yes, a working day works for her.", "8.1", "en", ["promise"]],
    ["Zapytajcie, czy ma czas. Dzień roboczy jej pasuje.", "8.1", "pl", ["promise"]],
    ["An email will tell whether an hour between 9 a.m. and 6 p.m. works for her.", "8.1", "en", []],
    ["Mailem ustalicie, czy zaproponowany przez was dzień roboczy jej pasuje.", "8.1", "pl", []],
    ["Praca po miesięcznym wypowiedzeniu jej pasuje.", "5.1", "pl", []],
  ];
  for (const [text, line, language, expected] of said) assert.deepEqual(kinds(text, line, language), expected, text);
});
