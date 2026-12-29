import assert from "node:assert/strict";
import { test } from "node:test";
import { answerQuestion, type PastTurn } from "../lib/answer.ts";
import { languageOf } from "../lib/language.ts";
import type { ModelRequest, ModelResult } from "../lib/model.ts";
import { PLAIN } from "../lib/style.ts";
import type { Answer, Reply, ReplyPart } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { candidate } from "./fixture.ts";

const QUESTION = "Zna Pythona i Javę?";
const WRITES: ReplyPart = {
  type: "fact",
  quotes: [{ fragment: 3, quote: "Ada pisze w TypeScripcie i Pythonie." }],
  text: "Ada pisze w TypeScripcie i Pythonie.",
};
const NO_JAVA: ReplyPart = { type: "gap", quotes: [], text: "Nie mam informacji, czy Ada zna Javę." };
/** No fragment holds the quote. */
const INVENTED: ReplyPart = {
  type: "fact",
  quotes: [{ fragment: 3, quote: "Ada uczy programowania." }],
  text: "Ada uczy programowania.",
};

function reply(parts: ReplyPart[], rest: Partial<Reply> = {}): Reply {
  return { language: "pl", parts, notices: [], links: [], ...rest };
}

const object = (value: Reply, costMicroUsd = 100): ModelResult<Reply> => ({ kind: "object", value, costMicroUsd });
const NO_OBJECT: ModelResult<Reply> = { kind: "no_object", costMicroUsd: 30 };
const FILTERED: ModelResult<Reply> = { kind: "filtered", costMicroUsd: 7 };

/** Asks with a model that gives `results` one after another, and keeps what it was sent and what was counted. */
async function ask(results: ModelResult<Reply>[], question = QUESTION, history: PastTurn[] = []) {
  const requests: ModelRequest<Reply>[] = [];
  const costs: number[] = [];
  const result = await answerQuestion({
    question,
    asked: languageOf(question),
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
    points: [],
    estimates: [],
    missing: [],
    notices,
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
  assert.deepEqual(costs, [100]);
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
  assert.match(String(user.content), /^Your reply was refused by the checks: part 2, quote_not_found: .*Ada uczy programowania/);
  assert.equal(requests[0].messages.length, 1);
  assert.deepEqual(refusals, ["quote_not_found"]);
  assert.equal(costMicroUsd, 150);
});

test("two refused replies keep the good parts", async () => {
  const refused = object(reply([WRITES, INVENTED]));
  const { answer, requests, refusals } = await ask([refused, refused]);
  assert.equal(requests.length, 2);
  assert.deepEqual(answer.points, [WRITES.text]);
  assert.deepEqual(answer.missing, [uiText.unconfirmed.pl]);
  assert.deepEqual(refusals, ["quote_not_found", "quote_not_found"]);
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
  assert.deepEqual(requests[0].messages, [
    { role: "user", content: JSON.stringify({ question: "Gdzie mieszka?" }) },
    { role: "assistant", content: "Ada mieszka w Toruniu." },
    { role: "user", content: JSON.stringify({ question: QUESTION }) },
  ]);
});

test("the sentence that says whom to ask stands under the model's own bare gap, never twice in a row", async () => {
  const sentence = candidate.texts.ask_candidate.pl;
  const bare = object(reply([NO_JAVA]));
  const { answer } = await ask([bare]);
  assert.deepEqual(answer.notices, [sentence]);
  assert.equal(answer.text, [NO_JAVA.text, sentence].join("\n"));

  const turn = past("chat", QUESTION, answer.text, [sentence]);
  assert.deepEqual((await ask([bare], QUESTION, [turn])).answer.notices, []);
  // The visitor may have seen it in the answer's other version alone.
  const other = { ...past("chat", QUESTION, NO_JAVA.text), restyled: [{ style: PLAIN, answer: turn.answer, costMicroUsd: 0 }] };
  assert.deepEqual((await ask([bare], QUESTION, [other])).answer.notices, []);
  assert.deepEqual((await ask([bare], QUESTION, [turn, past("chat", "Gdzie mieszka?", "W Toruniu.")])).answer.notices, [sentence]);

  // Beside another sentence the answer is no bare gap, and the code's own gap says nothing of the text.
  const [pay] = candidate.texts.notices.pay.pl;
  assert.deepEqual((await ask([object(reply([NO_JAVA], { notices: ["pay"] }))])).answer.notices, [pay]);
  const refused = object(reply([{ ...INVENTED, quotes: [] }]));
  assert.deepEqual((await ask([refused, refused])).answer.notices, []);
});
