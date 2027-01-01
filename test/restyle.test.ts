import assert from "node:assert/strict";
import { test } from "node:test";
import { POST as postChat } from "../app/api/chat/route.ts";
import { POST as postRestyle } from "../app/api/restyle/route.ts";
import { candidate } from "../candidate/index.ts";
import { SESSION_COOKIE } from "../lib/auth.ts";
import { warsawDay } from "../lib/limits.ts";
import { rewriteInstructions, rewriteManner } from "../lib/manner.ts";
import { rewordingFindings } from "../lib/rewording.ts";
import { sentencesIn } from "../lib/sentences.ts";
import { store } from "../lib/store.ts";
import { PLAIN } from "../lib/style.ts";
import type {
  ChatRequest,
  Conversation,
  RestyledPayload,
  RestyleRequest,
  Style,
  WebAnswerPayload,
} from "../lib/types.ts";
import { chatReply, FACT, FILTERED, GAP, modelGives, QUESTION, tokenOf } from "./anthropic.ts";
import { type DraftPart, drafted } from "./replies.ts";

const ORIGIN = "https://assistant.example.com";
const CONCISE: Style = { concise: true, friendly: false };
const { profile, texts } = candidate;
const words = (text: string): number => text.split(/\s+/).length;
/** The most words the model is told for a long piece. */
const wanted = (text: string): number => Math.floor(words(text) * 0.6);

const ESTIMATE: DraftPart = {
  ...FACT,
  type: "estimate",
  text: "Podobne zadanie jest więc w zasięgu na poziomie podstaw.",
};
const SHORT = {
  fact: sentencesIn(FACT.text).length > 1 ? FACT.text.slice(0, sentencesIn(FACT.text)[0].end).trim() : `Krótko: ${FACT.text}`,
  estimate: "Podobne zadanie: w zasięgu, na poziomie podstaw.",
  gap: "Żeglarstwo: nie mam informacji.",
};

function post(path: string, body: unknown, headers: Record<string, string>): Request {
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { host: new URL(ORIGIN).host, ...headers },
    body: JSON.stringify(body),
  });
}

const signedIn = (recipient: string) => ({ cookie: `${SESSION_COOKIE}=${tokenOf(recipient)}`, origin: ORIGIN });

async function answered(body: ChatRequest, recipient = "people"): Promise<WebAnswerPayload> {
  const response = await postChat(post("/api/chat", body, signedIn(recipient)));
  assert.equal(response.status, 200);
  return (await response.json()) as WebAnswerPayload;
}

const ask = (body: RestyleRequest, recipient = "people") =>
  postRestyle(post("/api/restyle", body, signedIn(recipient)));

async function restyled(
  { conversation_id, turn }: Pick<WebAnswerPayload, "conversation_id" | "turn">,
  { concise }: Style,
  recipient = "people",
): Promise<RestyledPayload> {
  const response = await ask({ conversation_id, turn, concise }, recipient);
  assert.equal(response.status, 200);
  return (await response.json()) as RestyledPayload;
}

async function refused(response: Response, status: number, code: string): Promise<void> {
  assert.equal(response.status, status);
  assert.equal(((await response.json()) as { code: string }).code, code);
}

async function stored(id: string): Promise<Conversation> {
  const conversation = await store().loadConversation(id);
  assert.ok(conversation);
  return conversation;
}

test("the last answer gets new words on the same sources, and a style that is there costs nothing", async () => {
  const recipient = "comparing";
  const requests = modelGives(
    chatReply([FACT, ESTIMATE, GAP], { links: [profile.links[0].id] }),
    { texts: [SHORT.fact, SHORT.estimate, SHORT.gap] },
  );
  const payload = await answered({ message: QUESTION }, recipient);
  const { conversation_id, turn: _turn, ai_generated: _, ...first } = payload;

  const short = await restyled(payload, CONCISE, recipient);
  const label = texts.estimate_label.pl;
  assert.deepEqual(short, {
    style: CONCISE,
    answer: {
      ...first,
      points: [SHORT.fact],
      estimates: [SHORT.estimate],
      missing: [SHORT.gap],
      text: [SHORT.fact, `${SHORT.estimate} (${label})`, SHORT.gap].join("\n"),
    },
  });
  const quotes = first.sources.map(({ quote }) => quote);
  assert.deepEqual(requests[1].system.map(({ text }) => text), [rewriteInstructions(profile)]);
  assert.deepEqual(requests[1].messages.map(({ role, content }) => [role, content[0].text]), [
    [
      "user",
      JSON.stringify({
        question: QUESTION,
        language: "pl",
        pieces: [
          { kind: "fact", text: FACT.text, quotes, ...(words(FACT.text) >= 12 && { most_words: wanted(FACT.text) }) },
          { kind: "estimate", text: ESTIMATE.text, quotes },
          { kind: "gap", text: GAP.text, quotes: [] },
        ],
      }),
    ],
    ["system", rewriteManner(CONCISE)],
  ]);

  assert.deepEqual(await restyled(payload, CONCISE, recipient), short);
  assert.deepEqual((await restyled(payload, { concise: false, friendly: false }, recipient)).answer, first);
  assert.equal(requests.length, 2);
  assert.equal(await store().takeDaySlot(recipient, warsawDay(new Date())), 3, "one question and one rewrite took a slot");

  const { turns, costMicroUsd } = await stored(conversation_id);
  assert.equal(turns.length, 1);
  assert.deepEqual(turns[0].answer, first);
  assert.deepEqual(turns[0].restyled.map(({ style, costMicroUsd }) => [style, costMicroUsd]), [
    [CONCISE, 600],
  ]);
  assert.equal(costMicroUsd, 1200);
  assert.equal(typeof turns[0].restyled[0].seconds, "number");
});

test("a text that loses a limit goes back with the reason until the calls end, and then its piece keeps its words", async () => {
  const lost = { texts: [SHORT.fact, "Podobne zadanie: w zasięgu.", SHORT.gap] };
  const requests = modelGives(chatReply([FACT, ESTIMATE, GAP]), lost, lost, lost);
  const first = await answered({ message: QUESTION });
  const { answer } = await restyled(first, CONCISE);
  assert.deepEqual(answer.estimates, [ESTIMATE.text]);
  assert.deepEqual([answer.points, answer.missing], [[SHORT.fact], [SHORT.gap]]);
  assert.equal(requests.length, 4);
  const refusal = requests[2].messages.at(-1)?.content[0].text ?? "";
  assert.match(refusal, /text 2, it no longer says that it is at a basic level, as „podstaw\.” does\. Give all 3 texts again/);
  assert.equal((await stored(first.conversation_id)).turns[0].restyled[0].costMicroUsd, 1800);

  // The provider's filter may stop the second call: what passed in the first stays.
  modelGives(chatReply([FACT, ESTIMATE]), { texts: lost.texts.slice(0, 2) }, FILTERED);
  const { answer: kept } = await restyled(await answered({ message: QUESTION }), CONCISE);
  assert.deepEqual([kept.points, kept.estimates], [[SHORT.fact], [ESTIMATE.text]]);
});

test("a short version that is not much shorter goes back, and the shorter one is shown", async () => {
  // Twice nearly the same: long in every candidate.
  const long: DraftPart = { ...FACT, text: `${FACT.text} Tak: ${FACT.text}` };
  const almost = long.text.slice(0, long.text.lastIndexOf(" "));
  const requests = modelGives(chatReply([long]), { texts: [almost] }, { texts: [SHORT.fact] });
  const first = await answered({ message: QUESTION });
  assert.deepEqual((await restyled(first, CONCISE)).answer.points, [SHORT.fact]);
  // What is shown of it has lost the sentences said twice.
  const reason = `text 1, it has ${words(almost)} words, and at most ${wanted(first.points[0])} are wanted`;
  assert.ok(requests[2].messages.at(-1)?.content[0].text.includes(reason));
});

test("a rewrite may not drop a word that makes the piece smaller", () => {
  const context = { language: "pl", exempt: [], known: [], isShorter: true } as const;
  const lost: [before: string, after: string][] = [
    ["Zagląda tam prawie codziennie.", "Zagląda tam codziennie."],
    ["Pomaga przy tym dorywczo od wiosny.", "Pomaga przy tym od wiosny."],
  ];
  for (const [before, after] of lost) assert.equal(rewordingFindings(before, after, context).length, 1, after);
  assert.deepEqual(rewordingFindings(lost[0][0], "Bywa tam prawie codziennie.", context), []);
});

test("the answer the page names is rewritten, not a later one it never got", async () => {
  const requests = modelGives(chatReply([FACT]), chatReply([GAP]), { texts: [SHORT.fact] });
  const first = await answered({ message: QUESTION });
  const { conversation_id } = first;
  assert.equal((await answered({ message: "A żeglarstwo?", conversation_id })).turn, 1);

  assert.deepEqual((await restyled(first, CONCISE)).answer.points, [SHORT.fact]);
  assert.equal(JSON.parse(requests[2].messages[0].content[0].text).question, QUESTION);
  const { turns } = await stored(conversation_id);
  assert.deepEqual(turns.map(({ restyled }) => restyled.length), [1, 0]);
  await refused(await ask({ conversation_id, turn: 2, concise: true }), 400, "invalid_request");
});

test("a rewrite of which no text passes is an error, and nothing of it is stored", async () => {
  modelGives(chatReply([GAP]), { texts: [] }, { texts: [GAP.text, GAP.text] }, { texts: [] });
  const { conversation_id, turn } = await answered({ message: QUESTION });
  const before = await stored(conversation_id);
  await refused(await ask({ conversation_id, turn, concise: true }), 502, "upstream_error");
  assert.deepEqual(await stored(conversation_id), before);
});

test("an English answer to a Polish question is rewritten in English", async () => {
  const gap = drafted("gap")("I have no information about sailing.");
  const requests = modelGives(chatReply([gap], { language: "en" }), { texts: ["Sailing: I have no information."] });
  const first = await answered({ message: QUESTION, mind: "odpowiadaj po angielsku" });
  const { answer } = await restyled(first, CONCISE);
  assert.equal(answer.language, "en");
  assert.deepEqual(answer.missing, ["Sailing: I have no information."]);
  assert.equal(requests.length, 2);
  assert.equal(requests[1].messages.length, 2);
});

test("only the conversation's own visitor, signed in on the page, gets a rewrite, and only of an answer with pieces", async () => {
  const requests = modelGives(chatReply([FACT]), chatReply([], { kinds: ["thanks"] }));
  const { conversation_id, turn } = await answered({ message: QUESTION });
  const body: RestyleRequest = { conversation_id, turn, concise: true };
  await refused(await ask(body, "somebody-else"), 404, "conversation_not_found");
  const bearer = { authorization: `Bearer ${tokenOf("people")}` };
  await refused(await postRestyle(post("/api/restyle", body, bearer)), 401, "missing_credential");
  await refused(await postRestyle(post("/api/restyle", { conversation_id, turn }, signedIn("people"))), 400, "invalid_request");

  const thanked = await answered({ message: "Dziękuję!", conversation_id });
  await refused(await ask({ ...body, turn: thanked.turn }), 400, "invalid_request");
  assert.equal(requests.length, 2);
});

test("a bare gap says whom to ask in the plain style alone, and not after an answer that has just said so", async () => {
  modelGives(chatReply([GAP]), chatReply([GAP]), { texts: [SHORT.gap] }, { texts: [GAP.text] });
  const first = await answered({ message: QUESTION });
  const second = await answered({ message: "A żeglarstwo?", conversation_id: first.conversation_id, concise: true });
  assert.deepEqual([first.notices, second.notices], [[texts.ask_candidate.pl], []]);
  assert.deepEqual((await restyled(first, CONCISE)).answer.notices, []);
  assert.deepEqual((await restyled(second, PLAIN)).answer.notices, []);
});
