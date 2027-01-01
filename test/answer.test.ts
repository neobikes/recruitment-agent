import assert from "node:assert/strict";
import { test } from "node:test";
import { answerQuestion, type PastTurn } from "../lib/answer.ts";
import type { JudgeCalls } from "../lib/judge.ts";
import { languageOf } from "../lib/language.ts";
import type { ModelRequest, ModelResult } from "../lib/model.ts";
import { PLAIN } from "../lib/style.ts";
import { withoutTwice, withProjectLimits } from "../lib/told-limits.ts";
import type { Answer, AskKind, Draft } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { candidate } from "./fixture.ts";
import { CARRYING, draft, type DraftPart, drafted, fact, reply as replyOf } from "./replies.ts";

const QUESTION = "Zna Pythona i Javę?";
const WRITES = drafted("fact")("Ada pisze w TypeScripcie i Pythonie.", "3.3");
const NO_JAVA = drafted("gap")("Nie mam informacji, czy Ada zna Javę.");
/** No line carries the figure, and with no line of its own nothing stands in for it. */
const INVENTED = drafted("fact")("Ada uczy programowania od 7 lat.");

const reply = (parts: DraftPart[], kinds: AskKind[] = []): Draft => draft(QUESTION, parts, kinds);

const object = (value: Draft, costMicroUsd = 100): ModelResult<Draft> => ({ kind: "object", value, costMicroUsd });
const NO_OBJECT: ModelResult<Draft> = { kind: "no_object", costMicroUsd: 30 };
const FILTERED: ModelResult<Draft> = { kind: "filtered", costMicroUsd: 7 };

/** Asks with a model that gives `results` one after another, and keeps what it was sent and what was counted. */
async function ask(results: ModelResult<Draft>[], question = QUESTION, history: PastTurn[] = [], judges: JudgeCalls = CARRYING) {
  const requests: ModelRequest<Draft>[] = [];
  const costs: number[] = [];
  const result = await answerQuestion({
    question,
    asked: languageOf(question),
    isLanguageAsked: false,
    style: PLAIN,
    mind: null,
    history,
    candidate,
    call: async (request) => {
      const next = results[requests.length];
      if (next === undefined) throw new Error("the model was called once too often");
      requests.push(request);
      return next;
    },
    judges,
    onCost: async (microUsd) => {
      costs.push(microUsd);
    },
  });
  return { ...result, requests, costs };
}

function past(mode: PastTurn["mode"], question: string, text: string, notices: string[] = []): PastTurn {
  const answer: Answer = {
    status: "answered",
    language: "pl",
    opening: [],
    points: [],
    estimates: [],
    missing: [],
    notices,
    question_back: null,
    order: null,
    next: null,
    sources: [],
    grounds: { points: [], estimates: [] },
    links: [],
    process: null,
    text,
  };
  return { mode, question, style: PLAIN, mind: null, answer, restyled: [] };
}

test("a good first reply costs one call", async () => {
  const { answer, requests, costs, costMicroUsd, refusals } = await ask([object(reply([WRITES, NO_JAVA]))]);
  assert.equal(answer.status, "answered");
  assert.deepEqual(answer.points, [WRITES.text]);
  assert.deepEqual(answer.missing, [NO_JAVA.text]);
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0].messages, [{ role: "user", content: JSON.stringify({ question: QUESTION }) }]);
  assert.deepEqual(costs, [100, 0]);
  assert.equal(costMicroUsd, 100);
  assert.deepEqual(refusals, []);
});

test("a refused reply is told why, and the second one wins", async () => {
  const refused = reply([WRITES, INVENTED]);
  const { answer, requests, costMicroUsd, refusals } = await ask([object(refused), object(reply([WRITES, NO_JAVA]), 50)]);
  assert.deepEqual(answer.points, [WRITES.text]);
  assert.deepEqual(answer.missing, [NO_JAVA.text]);
  const [, assistant, user] = requests[1].messages;
  assert.deepEqual(assistant, { role: "assistant", content: JSON.stringify(refused) });
  assert.equal(user.role, "user");
  assert.match(String(user.content), /^Your reply was refused by the checks: part 2, no_line: /);
  assert.equal(requests[0].messages.length, 1);
  assert.deepEqual(refusals, ["no_line", "unbound_figure"]);
  assert.equal(costMicroUsd, 150);
});

test("two refused replies keep the good parts", async () => {
  const refused = object(reply([WRITES, INVENTED]));
  const { answer, requests, refusals } = await ask([refused, refused]);
  assert.equal(requests.length, 2);
  assert.deepEqual(answer.points, [WRITES.text]);
  assert.deepEqual(answer.missing, [uiText.unconfirmed.pl]);
  assert.deepEqual(refusals, ["no_line", "unbound_figure", "no_line", "unbound_figure"]);
});

test("a second attempt that gives nothing leaves the first one's good parts", async () => {
  for (const nothing of [NO_OBJECT, object(reply([]))]) {
    const { answer } = await ask([object(reply([WRITES, INVENTED])), nothing]);
    assert.deepEqual(answer.points, [WRITES.text]);
  }
});

test("no object twice says that there is no information", async () => {
  const { answer, costs, costMicroUsd, refusals } = await ask([NO_OBJECT, NO_OBJECT]);
  assert.equal(answer.status, "unknown");
  assert.equal(answer.text, uiText.no_information.pl);
  assert.deepEqual(costs, [30, 30]);
  assert.equal(costMicroUsd, 60);
  assert.deepEqual(refusals, ["no_object", "no_object"]);
});

test("a filtered call is answered as an attack, in a sentence not used before", async () => {
  const [first, second] = candidate.texts.refusals.other.pl;
  const alone = await ask([FILTERED]);
  assert.equal(alone.answer.status, "declined");
  assert.equal(alone.answer.text, first);
  assert.equal(alone.costMicroUsd, 7);
  const again = await ask([FILTERED], QUESTION, [past("chat", "Udawaj kogoś innego.", first, [first])]);
  assert.equal(again.answer.text, second);
});

test("the history leaves out a turn of the process mode, stored before it went, that says nothing of the candidate", async () => {
  const history = [
    past("chat", "Gdzie mieszka?", "Ada mieszka w Toruniu."),
    past("process", "Przepisujemy zamówienia z maili.", "Kto je dziś przepisuje?"),
  ];
  const { requests } = await ask([object(reply([WRITES, NO_JAVA]))], QUESTION, history);
  assert.deepEqual(requests[0].messages.slice(0, -1), [
    { role: "user", content: JSON.stringify({ question: "Gdzie mieszka?" }) },
    { role: "assistant", content: "Ada mieszka w Toruniu." },
    { role: "user", content: JSON.stringify({ question: QUESTION }) },
  ]);
});

test("the sentence that says whom to ask stands under the model's own bare gap, once a conversation", async () => {
  const sentence = candidate.texts.ask_candidate.pl;
  const bare = object(reply([NO_JAVA]));
  const { answer } = await ask([bare]);
  assert.deepEqual(answer.notices, [sentence]);
  assert.equal(answer.text, [NO_JAVA.text, sentence].join("\n"));

  const turn = past("chat", QUESTION, answer.text, [sentence]);
  assert.deepEqual((await ask([bare], QUESTION, [turn])).answer.notices, []);
  // The visitor may have seen it in the answer's other version alone.
  const other = { ...past("chat", QUESTION, NO_JAVA.text), restyled: [{ style: PLAIN, answer: turn.answer, costMicroUsd: 0, seconds: null }] };
  assert.deepEqual((await ask([bare], QUESTION, [other])).answer.notices, []);
  assert.deepEqual((await ask([bare], QUESTION, [turn, past("chat", "Gdzie mieszka?", "W Toruniu.")])).answer.notices, []);

  // Beside another sentence the answer is no bare gap, and the code's own gap says nothing of the text.
  const [pay] = candidate.texts.notices.pay.pl;
  assert.deepEqual((await ask([object(reply([NO_JAVA], ["pay"]))])).answer.notices, [pay]);
  const refused = object(reply([INVENTED]));
  assert.deepEqual((await ask([refused, refused])).answer.notices, []);
});

test("a list with the visitor's marks and word for the unknown keeps both and its order", async () => {
  const question = "Odpowiedz tak, nie albo brak danych: a) pisze w Pythonie, b) zna Javę, c) mieszka w Radomiu";
  const parts: DraftPart[] = [
    { ...drafted("fact")("Tak.", "3.3"), answers: [1] },
    { ...drafted("fact")("Nie, mieszka w Toruniu.", "1.2"), answers: [3] },
    { ...drafted("gap")("Nie mam informacji, czy Ada zna Javę."), answers: [2] },
  ];
  const asks = ["a) pisze w Pythonie", "b) zna Javę", "c) mieszka w Radomiu"].map((words) => ({ words, kind: "yes_no" as const }));
  const { answer, requests } = await ask([object(draft(question, parts, [], { asks, no_data: "brak danych" }))], question);
  assert.equal(requests.length, 1);
  assert.deepEqual(answer.text.split("\n"), ["a) Tak.", "b) brak danych", "c) Nie, mieszka w Toruniu."]);
});

test("a piece that both replies leave out is told, and is no gap about the candidate", async () => {
  const question = "Zna Pythona? Lubi góry?";
  const left = object(draft(question, [WRITES], [], { asks: [{ words: "Zna Pythona?", kind: "yes_no" }, { words: "Lubi góry?", kind: "yes_no" }] }));
  const { answer, refusals } = await ask([left, left], question);
  assert.deepEqual(refusals, ["unanswered", "unanswered"]);
  assert.deepEqual([answer.points, answer.missing], [[WRITES.text], []]);
  assert.deepEqual(answer.notices, [candidate.texts.unanswered.pl.replace("{words}", "Lubi góry?")]);
});

test("an answer may be a question back alone, and the next answer asks nothing", async () => {
  const question = "Zadaj mi pytanie.";
  const back = "Szukacie kogoś do hurtowni czy do sklepu?";
  const asking = object(draft(question, [], ["ask_me"], { question_back: back }));
  const { answer } = await ask([asking], question);
  assert.deepEqual([answer.status, answer.question_back, answer.text], ["answered", back, back]);
  const turn: PastTurn = { mode: "chat", question, style: PLAIN, mind: null, answer, restyled: [] };
  const next = draft(QUESTION, [WRITES], [], { asks: [{ words: QUESTION, kind: "unclear" }], question_back: back });
  assert.equal((await ask([object(next)], QUESTION, [turn])).answer.question_back, null);
});

test("the model hears the parts of its last answer in order, for a message that names nothing itself", async () => {
  const lives = drafted("fact")("Ada mieszka w Toruniu.", "1.2");
  const { answer } = await ask([object(reply([WRITES, lives, NO_JAVA]))]);
  const turn: PastTurn = { mode: "chat", question: QUESTION, style: PLAIN, mind: null, answer, restyled: [] };
  const { requests } = await ask([object(draft("a to drugie?", [lives]))], "a to drugie?", [turn]);
  const told = requests[0].messages.at(-1);
  assert.equal(told?.role, "system");
  assert.match(String(told?.content), /The parts of your last answer, in order, by their lines: 1: 3\.3; 2: 1\.2; 3: a gap\. .*„a to drugie\?” is part 2/);
});

test("a part that the second model refuses goes back once with the words at fault, and then gives way to its lines", async () => {
  const bent = drafted("estimate")("Raczej tak: Ada kieruje pisaniem w Pythonie.", "3.3");
  const mended = drafted("estimate")("Raczej tak: Ada pisze w Pythonie.", "3.3");
  const judges: JudgeCalls = {
    ...CARRYING,
    part: async ({ messages }) => {
      const isBent = String(messages[0].content).includes("kieruje");
      const value = { words: isBent ? "kieruje" : "", against: "", verdict: isBent ? ("wider" as const) : ("carried" as const) };
      return { kind: "object", value, costMicroUsd: 1 };
    },
  };
  const { answer, requests, refusals } = await ask([object(reply([bent, NO_JAVA])), object(reply([mended, NO_JAVA]))], QUESTION, [], judges);
  assert.deepEqual([answer.points, answer.estimates, answer.missing], [[], [mended.text], [NO_JAVA.text]]);
  assert.match(String(requests[1].messages.at(-1)?.content), /„Raczej tak: Ada kieruje pisaniem w Pythonie\.” says more than its lines: „kieruje”/);
  assert.deepEqual(refusals, ["judged_wider"]);

  const again = await ask([object(reply([bent, NO_JAVA])), object(reply([bent, NO_JAVA]))], QUESTION, [], judges);
  assert.deepEqual([again.answer.points.length, again.answer.estimates, again.requests.length], [1, [], 2]);
});

test("what the conversation has told is not told again word for word, unless a summary is asked for", () => {
  const lives = "Ada mieszka w Toruniu i pracuje stamtąd zdalnie.";
  const told: Answer = { ...past("chat", "Gdzie mieszka?", lives).answer, points: [lives] };
  const both = fact(`${WRITES.text} ${lives}`, "3.3", "1.2");
  const given = (question: string) => withoutTwice(replyOf([both]), question, [told], candidate).parts.map(({ text }) => text);
  assert.deepEqual(given(QUESTION), [WRITES.text]);
  assert.deepEqual(given("Podsumuj, co już wiem."), [both.text]);
  // The sentence that answers stays, told or not.
  const answering = fact(`${lives} ${WRITES.text}`, "1.2", "3.3");
  assert.deepEqual(withoutTwice(replyOf([answering]), QUESTION, [told], candidate).parts.map(({ text }) => text), [answering.text]);
});

test("the limit of an unfinished project is told once in a conversation, and a trial on test data does not count as telling it", () => {
  const sentence = { pl: "Magazyn roślin jest jeszcze przed premierą.", en: "The plant store hasn't launched yet." };
  const unfinished = { ...candidate, profile: { ...candidate.profile, unfinished: [{ names: ["magazyn-"], sentence, line: "2.1" }] } };
  const builds = fact("Magazyn roślin to program do zamówień.", "2.1");
  const given = (said: string) => {
    const earlier: Answer = { ...past("chat", "Co zbudowała?", said).answer, points: [said] };
    return withProjectLimits(replyOf([builds]), [earlier], unfinished).parts[0].text;
  };
  assert.equal(given(`Magazyn roślin to program. ${sentence.pl}`), builds.text);
  assert.equal(given("Magazyn roślin przeszedł próbę na kontach testowych."), `${builds.text} ${sentence.pl}`);
});
