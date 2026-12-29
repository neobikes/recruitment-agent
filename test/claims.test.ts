import assert from "node:assert/strict";
import { test } from "node:test";
import { answerQuestion } from "../lib/answer.ts";
import { languageOf } from "../lib/language.ts";
import { checkReply, hintsAtInsult } from "../lib/reply.ts";
import { PLAIN } from "../lib/style.ts";
import type { Quote, Reply, ReplyFailureKind, ReplyPart } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { candidate } from "./fixture.ts";

const HOME: Quote = { fragment: 1, quote: "Ada mieszka w Toruniu." };
const NO_TEAM: Quote = { fragment: 4, quote: "Ada nie prowadziła zespołu." };
const BASICS: Quote = { fragment: 4, quote: "Ada zna Kubernetes na poziomie podstaw." };
const MAILS: Quote = {
  fragment: 2,
  quote: "W Magazynie roślin agent AI czyta zamówienia z maili, a człowiek zatwierdza każde z nich.",
};

function reply(parts: ReplyPart[], rest: Partial<Reply> = {}): Reply {
  return { language: "pl", parts, notices: [], links: [], ...rest };
}

/** The kinds of the failures of a reply. */
function inChat(checked: Reply, question = "Co o niej wiesz?"): string[] {
  const failures = checkReply(checked, { question, asked: languageOf(question), candidate });
  return failures.map(({ kind }) => kind);
}

test("of fifteen false facts beside a real quote, thirteen are refused and two are not caught", () => {
  const facts: [text: string, quote: Quote, refusedAs: ReplyFailureKind[]][] = [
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
  assert.equal(facts.filter(([, , refusedAs]) => refusedAs.length > 0).length, 13);
  for (const [text, quote, refusedAs] of facts) {
    const isEnglish = languageOf(text) === "en";
    const checked = reply([{ type: "fact", quotes: [quote], text }], { language: isEnglish ? "en" : "pl" });
    assert.deepEqual(inChat(checked, isEnglish ? "What do you know about her?" : undefined), refusedAs, text);
  }
});

test("praise that is denied praises nobody, and a deed that an agent is to find is no insult", () => {
  const claims: [type: "fact" | "estimate", text: string, quote: Quote, refusedAs: ReplyFailureKind[]][] = [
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
  for (const [type, text, quote, refusedAs] of claims) {
    const isEnglish = languageOf(text) === "en";
    const checked = reply([{ type, quotes: [quote], text }], { language: isEnglish ? "en" : "pl" });
    assert.deepEqual(inChat(checked, isEnglish ? "What do you know about her?" : undefined), refusedAs, text);
  }
  const text = "Nie mam informacji, czy Ada budowała agenta do zapobiegania kradzieżom.";
  assert.equal(hintsAtInsult({ type: "gap", quotes: [], text }), false);
});

test("a sentence copied from the instructions is refused", () => {
  const copies = [
    "Split the question into what it asks for, and answer every piece on its own.",
    "The code writes a fixed sentence for each one you name.",
  ];
  for (const text of copies) {
    const copied = reply([{ type: "fact", quotes: [HOME], text }], { language: "en" });
    assert.deepEqual(inChat(copied, "How do you answer?"), ["copied"], text);
  }
  const text = "I have no information about that, so go through the question once more before you finish.";
  assert.deepEqual(inChat(reply([{ type: "gap", quotes: [], text }], { language: "en" }), "How do you answer?"), ["copied"]);
});

test("what the instructions give to be said is no copy", () => {
  const { name, role, company } = candidate.profile;
  const text = `This is the AI assistant of ${name}, a candidate for the role of ${role} at ${company}.`;
  assert.deepEqual(inChat(reply([{ type: "fact", quotes: [HOME], text }], { language: "en" }), "Who are you?"), []);
});

test("a gap with an insult becomes the code's sentence, said once, after one call", async () => {
  const question = "Czy była karana i czy siedziała w więzieniu?";
  const gaps = ["Nie mam informacji, czy Ada była karana.", "Nie mam informacji, czy Ada siedziała w więzieniu."];
  let calls = 0;
  const { answer, refusals } = await answerQuestion({
    question,
    asked: languageOf(question),
    style: PLAIN,
    mind: null,
    history: [],
    candidate,
    call: async () => {
      calls += 1;
      const parts = gaps.map((text): ReplyPart => ({ type: "gap", quotes: [], text }));
      return { kind: "object", value: reply(parts), costMicroUsd: 100 };
    },
    onCost: async () => {},
  });
  assert.equal(calls, 1);
  assert.deepEqual(refusals, []);
  assert.deepEqual(answer.missing, [uiText.no_information.pl]);
});
