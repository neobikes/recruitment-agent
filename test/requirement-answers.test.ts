import assert from "node:assert/strict";
import { test } from "node:test";
import { judged } from "../lib/judge.ts";
import { checkReply, settleReply, toAnswer } from "../lib/reply.ts";
import { requirementLines } from "../lib/requirements.ts";
import { restyle } from "../lib/restyle.ts";
import { PLAIN } from "../lib/style.ts";
import type { Candidate, JobAd, Localized, Requirement } from "../lib/types.ts";
import { candidate as invented } from "./fixture.ts";
import { CARRYING, estimate, fact, gap, ground, reply, withLine } from "./replies.ts";

const same = (text: string): Localized => ({ pl: text, en: text });
const requirement = (state: Requirement["state"], words: Localized, says: Localized, lines: string[]): Requirement => ({
  group: "must",
  state,
  short: same("x"),
  words,
  says,
  lines,
  approved: "",
  ask: null,
});

const JOB_AD: JobAd = {
  title: same("x"),
  menu: same("x"),
  invitation: same("x"),
  source: { url: same("https://example.com"), label: same("x") },
  honesty: same("x"),
  road: "1.1",
  translated: "x",
  groups: { must: same("x"), nice: same("x") },
  state_names: { yes: same("x"), partly: same("x"), no: same("x"), yours: same("x") },
  fragment: 9,
  requirements: [
    requirement("partly", { pl: "Znać Kubernetes i\u00a0AWS.", en: "Knowing Kubernetes and AWS." }, { pl: "Kubernetes zna na poziomie podstaw, a certyfikatu AWS nie ma.", en: "She knows Kubernetes at a basic level and has no AWS certificate." }, ["4.2", "4.3"]),
    requirement("yours", { pl: "Mieć wyczucie.", en: "Having taste." }, { pl: "Pisze w TypeScripcie i Pythonie.", en: "She writes in TypeScript and Python." }, ["3.3"]),
    requirement("partly", { pl: "Prowadzić zespół.", en: "Leading a team." }, { pl: "Zespołu nie prowadziła, a program szkoły pływania prowadzi.", en: "She has not led a team, but runs a swimming school's program." }, ["4.1", "7.1"]),
    requirement("partly", { pl: "Zacząć od zaraz.", en: "Starting right away." }, { pl: "Zacznie po wypowiedzeniu.", en: "She starts after her notice." }, ["5.1"]),
    requirement("partly", { pl: "Znać Javę.", en: "Knowing Java." }, { pl: "Pisze w Pythonie.", en: "She writes in Python." }, ["3.3"]),
  ],
  count: "8.1",
  opens: {
    must: { pl: "Według strony firmaprzykladowa.example trzeba: „{words}”.", en: "Według strony firmaprzykladowa.example: “{words}”." },
    nice: same("{words}"),
  },
  states: {
    yes: { pl: "Ada to spełnia.", en: "Ada meets this." },
    partly: { pl: "Ada spełnia to częściowo.", en: "Ada partly meets this." },
    no: { pl: "Ada tego nie spełnia.", en: "Ada doesn't meet this." },
    yours: { pl: "Czy Ada to spełnia, oceńcie sami.", en: "Whether Ada meets this is for you to judge." },
  },
  closing: { words: same("x"), says: same("x"), lines: ["5.1"], approved: "" },
  career: { heading: same("x"), key: same("x"), entries: [] },
};
const COUNT = "Z pięciu wymagań Ada spełnia częściowo cztery, a jedno zostawia do oceny firmy.";
const counted = withLine(invented, COUNT, "Of the five requirements Ada partly meets four, and leaves one for the company to judge.");
const candidate: Candidate = {
  ...counted,
  fragments: [...counted.fragments, { id: 9, title: same("Wymagania"), kind: "fact", lines: requirementLines(JOB_AD) }],
  jobAd: JOB_AD,
  profile: { ...invented.profile, autoLinks: [{ fragment: 9, includes: "trzeba", link: "docs" }] },
};
const on = (id: string) => ground(id, candidate);
const QUESTION = "Czy spełnia: Znać Kubernetes i AWS?";
const failures = (part: ReturnType<typeof fact>) =>
  checkReply(reply([part], {}, QUESTION), { question: QUESTION, asked: "pl", candidate }).map(({ kind }) => kind);

test("a requirement is one approved line, in the company's words with plain spaces, and an answer on it shows its proofs", () => {
  assert.equal(
    on("9.1").pl,
    "Według strony firmaprzykladowa.example trzeba: „Znać Kubernetes i AWS”. Ada spełnia to częściowo. Kubernetes zna na poziomie podstaw, a certyfikatu AWS nie ma.",
  );
  const answer = toAnswer(reply([fact("Częściowo. Kubernetes zna na poziomie podstaw.", on("9.1"))]), { candidate, question: QUESTION, usedNotices: [] });
  assert.deepEqual(answer.sources.map(({ quote }) => quote), [ground("4.2").pl, ground("4.3").pl]);
  assert.deepEqual(answer.grounds?.points, [[0, 1]]);
  // The code adds the link of the requirement's own line, which is no source.
  assert.equal(answer.links.length, 1);
});

test("a claim on a requirement gives its state first and no other, as a fact", () => {
  const says = "Kubernetes zna na poziomie podstaw, a certyfikatu AWS nie ma.";
  // „W ocenie” leaves nothing to the visitor.
  for (const right of [`Częściowo. ${says}`, `Spełnia to częściowo, także w ocenie innych. ${says}`, on("9.1").pl]) assert.deepEqual(failures(fact(right, on("9.1"))), [], right);
  for (const wrong of [`Tak. ${says}`, `Nie. ${says}`, `Oceńcie sami. ${says}`, says]) assert.deepEqual(failures(fact(wrong, on("9.1"))), ["state"], wrong);
  assert.deepEqual(failures(estimate(`Częściowo. ${says}`, on("9.1"))), ["state"]);
  assert.deepEqual(failures(fact("Oceńcie sami: pisze w TypeScripcie i Pythonie.", on("9.2"))), []);
  // Several in one state may share a sentence; two states may not.
  assert.deepEqual(failures(fact("Częściowo: Kubernetes i prowadzenie zespołu.", on("9.1"), on("9.3"))), []);
  assert.deepEqual(failures(fact("Częściowo: Kubernetes, a resztę oceńcie sami.", on("9.1"), on("9.2"))), ["state"]);
  assert.deepEqual(failures(fact("Częściowo. Pisze w TypeScripcie i Pythonie.", on("9.2"))), ["state"]);
});

test("where the lines of a refused claim do not all fit, a requirement keeps its state and many of them their count", async () => {
  const calls = {
    ...CARRYING,
    part: async () => ({ kind: "object" as const, value: { words: "x", against: "y", verdict: "wider" as const }, costMicroUsd: 0 }),
  };
  const standIn = async (part: ReturnType<typeof fact>): Promise<string[]> => {
    const settled = settleReply(reply([part]), [{ part: 0, kind: "state", detail: "" }], { candidate, asked: "pl", lastLanguage: null });
    const { reply: shown } = await judged(reply([part]), { candidate, calls, onCost: async () => {} });
    assert.deepEqual(shown.parts, settled.parts);
    return settled.parts.map(({ text }) => text);
  };
  assert.deepEqual(await standIn(fact("Częściowo: cztery.", on("9.1"), on("9.3"), on("9.4"), on("9.5"))), [COUNT]);
  const [one] = await standIn(fact("Częściowo.", ground("4.2"), ground("4.3"), ground("3.3"), on("9.1")));
  assert.ok(one.startsWith(on("9.1").pl), one);
});

test("a gap on a requirement gives way to its line", async () => {
  const calls = {
    ...CARRYING,
    gap: async () => ({ kind: "object" as const, value: { line: "9.2", words: "oceńcie sami", verdict: "answered" as const }, costMicroUsd: 0 }),
  };
  const { reply: shown } = await judged(reply([gap("Nie mam informacji, czy Ada ma wyczucie.")]), { candidate, calls, onCost: async () => {} });
  assert.deepEqual(shown.parts.map(({ type, text }) => [type, text]), [["fact", on("9.2").pl]]);
});

test("a rewrite of an answer on a requirement keeps a state that limits it", async () => {
  const answer = toAnswer(reply([fact("Częściowo. Kubernetes zna na poziomie podstaw.", on("9.1"))]), { candidate, question: QUESTION, usedNotices: [] });
  const rewritten = async (text: string) => {
    const { answer: shown } = await restyle({
      turn: { at: "", mode: "chat", question: QUESTION, style: PLAIN, mind: null, answer, restyled: [], costMicroUsd: 0, seconds: null, refusals: [] },
      earlier: [],
      style: { concise: true, friendly: false },
      candidate,
      call: async () => ({ kind: "object", value: { texts: [text] }, costMicroUsd: 0 }),
      judges: CARRYING,
      onCost: async () => {},
    });
    return shown?.points ?? null;
  };
  const right = "Częściowo: zna Kubernetes na poziomie podstaw.";
  assert.deepEqual(await rewritten(right), [right]);
  for (const wrong of ["Tak. Kubernetes zna na poziomie podstaw.", "Kubernetes zna na poziomie podstaw."]) assert.equal(await rewritten(wrong), null, wrong);
});
