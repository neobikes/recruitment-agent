import assert from "node:assert/strict";
import { test } from "node:test";
import { POST as postChat } from "../app/api/chat/route.ts";
import { POST as postSession } from "../app/api/session/route.ts";
import { POST as postToken } from "../app/api/token/route.ts";
import { candidate } from "../candidate/index.ts";
import { CONVERSATION_COOKIE, SESSION_COOKIE } from "../lib/auth.ts";
import { allLines } from "../lib/lines.ts";
import { store } from "../lib/store.ts";
import { newLinkId, signHandoverCode } from "../lib/tokens.ts";
import type { AnswerPayload, ChatRequest, Conversation, WebAnswerPayload } from "../lib/types.ts";
import {
  chatReply,
  FACT,
  FACT_SOURCE,
  GAP,
  IN_AN_HOUR,
  modelGives,
  QUESTION,
  SECRET,
  tokenOf,
} from "./anthropic.ts";
import { drafted } from "./replies.ts";

const ORIGIN = "https://assistant.example.com";
const { profile, texts } = candidate;

/** An estimate that rests on another line than `FACT`. */
const [ESTIMATE_LINE] = allLines(candidate.fragments).filter(({ pl }) => pl !== FACT_SOURCE.quote);
const ESTIMATE = drafted("estimate")("Podobne zadanie jest więc w zasięgu.", ESTIMATE_LINE.id);

function post(path: string, body: unknown, headers: Record<string, string>): Request {
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { host: new URL(ORIGIN).host, ...headers },
    body: JSON.stringify(body),
  });
}

const ask = (body: ChatRequest, recipient = "program") =>
  postChat(post("/api/chat", body, { authorization: `Bearer ${tokenOf(recipient)}` }));

async function answered(body: ChatRequest): Promise<AnswerPayload> {
  const response = await ask(body);
  assert.equal(response.status, 200);
  return (await response.json()) as AnswerPayload;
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

test("a question with a token gets every documented field, and the same conversation goes on", async () => {
  const [link] = profile.links;
  const requests = modelGives(chatReply([FACT, ESTIMATE, GAP], { links: [link.id] }), chatReply([GAP]));
  const { conversation_id, links, suggestions = [], ...payload } = await answered({ message: QUESTION });
  assert.equal(suggestions.length, 2);
  const label = texts.estimate_label.pl;
  const estimateTitle = candidate.fragments.find(({ id }) => id === ESTIMATE_LINE.fragment)?.title.pl;
  assert.deepEqual(payload, {
    status: "answered",
    text: [FACT.text, `${ESTIMATE.text} (${label})`, GAP.text].join("\n"),
    sources: [FACT_SOURCE, { id: ESTIMATE_LINE.fragment, title: estimateTitle, quote: ESTIMATE_LINE.pl }],
    language: "pl",
    missing: [GAP.text],
    estimate: { label, text: ESTIMATE.text },
    ai_generated: true,
  });
  assert.deepEqual(links[0], { label: link.label.pl, url: link.url });

  const next = await answered({ message: "A co jeszcze wiesz?", conversation_id });
  assert.equal(next.conversation_id, conversation_id);
  assert.equal(next.status, "unknown");
  assert.equal(next.text, `${GAP.text}\n${texts.ask_candidate.pl}`);
  assert.equal(next.estimate, null);
  assert.deepEqual(
    requests[1].messages.slice(0, -1).map(({ content }) => content[0].text),
    [JSON.stringify({ question: QUESTION }), payload.text, JSON.stringify({ question: "A co jeszcze wiesz?" })],
  );
  const conversation = await stored(conversation_id);
  assert.equal(conversation.turns.length, 2);
  assert.equal(conversation.costMicroUsd, 1200);
  for (const { seconds } of conversation.turns) assert.ok(seconds !== null && seconds >= 0);
});

test("a message that is missing, empty or of a wrong type is refused with its name and what is wrong with it", async () => {
  const requests = modelGives();
  const refusedFor = async (body: object) => {
    const response = await postChat(post("/api/chat", body, { authorization: `Bearer ${tokenOf("program")}` }));
    assert.equal(response.status, 400);
    return response.json();
  };
  const error = (problem: string) => ({ code: "invalid_request", message: `The field "message" ${problem}.`, field: "message" });
  assert.deepEqual(await refusedFor({}), error("is missing"));
  assert.deepEqual(await refusedFor({ message: " " }), error("is empty"));
  assert.deepEqual(await refusedFor({ message: 5 }), error("must be a string"));
  // No single field is at fault in a body that is no object.
  assert.deepEqual(await refusedFor([]), { code: "invalid_request", message: "The request is not valid." });
  assert.equal(requests.length, 0);
});

test("a request needs a token, and a cookie also the Origin of this site", async () => {
  modelGives();
  await refused(await postChat(post("/api/chat", { message: QUESTION }, {})), 401, "missing_credential");
  const cookie = `${SESSION_COOKIE}=${tokenOf("people")}`;
  await refused(await postChat(post("/api/chat", { message: QUESTION }, { cookie })), 403, "origin_not_allowed");
});

test("thirty questions in a row pass, and the next one is refused with the seconds to wait", async () => {
  modelGives(...Array.from({ length: 30 }, () => chatReply([GAP])));
  for (let asked = 1; asked <= 30; asked += 1) {
    assert.equal((await ask({ message: QUESTION }, "in-a-hurry")).status, 200, `question ${asked}`);
  }
  const response = await ask({ message: QUESTION }, "in-a-hurry");
  assert.ok(Number(response.headers.get("retry-after")) >= 1);
  await refused(response, 429, "rate_limited");
});

test("a paused assistant refuses a question of a program", async () => {
  modelGives();
  await store().setPaused(true);
  try {
    await refused(await ask({ message: QUESTION }), 503, "agent_paused");
  } finally {
    await store().setPaused(false);
  }
});

test("a link signs a browser in to the chat and uses no reveal; a program's token uses one, up to the last", async () => {
  const fields = { linkId: newLinkId(), apiRecipient: "program", webRecipient: "people", reveals: 1, exp: IN_AN_HOUR };
  const code = signHandoverCode(SECRET, fields);
  const signedIn = await postSession(post("/api/session", { code }, { origin: ORIGIN }));
  assert.equal(signedIn.status, 200);
  assert.equal(await store().revealsUsed(fields.linkId), 0);

  modelGives(chatReply([FACT, GAP]));
  const cookie = signedIn.headers.getSetCookie().map((line) => line.split(";")[0]).join("; ");
  const response = await postChat(post("/api/chat", { message: QUESTION }, { cookie, origin: ORIGIN }));
  assert.equal(response.status, 200);
  const answer = (await response.json()) as WebAnswerPayload;
  assert.deepEqual(answer.points, [FACT.text]);
  assert.deepEqual(answer.missing, [GAP.text]);
  assert.equal(answer.ai_generated, true);
  assert.ok(response.headers.getSetCookie()[0].startsWith(`${CONVERSATION_COOKIE}=${answer.conversation_id};`));

  const reveal = async () => (await (await postToken(post("/api/token", { code }, {}))).json()) as object;
  assert.deepEqual(await reveal(), {
    state: "revealed",
    agent_token: tokenOf("program"),
    remaining: 0,
    expires_at: IN_AN_HOUR,
  });
  assert.deepEqual(await reveal(), { state: "used_up" });
});
