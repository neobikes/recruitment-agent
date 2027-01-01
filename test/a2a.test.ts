import assert from "node:assert/strict";
import { test } from "node:test";
import { AgentCard, type AgentSkill, Message } from "@a2a-js/sdk";
import { GET as getCard } from "../app/.well-known/agent-card.json/route.ts";
import { POST as postA2a } from "../app/api/a2a/route.ts";
import { candidate } from "../candidate/index.ts";
import { ERRORS } from "../lib/errors.ts";
import { store } from "../lib/store.ts";
import type { AnswerPayload } from "../lib/types.ts";
import { chatReply, FACT, FACT_SOURCE, GAP, modelGives, tokenOf } from "./anthropic.ts";

const QUESTION = "Czym się zajmuje ta osoba i czy zna się na żeglarstwie?";
const { profile, texts } = candidate;
const authorization = `Bearer ${tokenOf("program")}`;

interface Reply {
  jsonrpc: string;
  id: unknown;
  result?: { message: unknown };
  error?: { code: number; message: string; data?: unknown };
}

function call(method: string, params: object, headers: Record<string, string>): Promise<Response> {
  return postA2a(
    new Request("https://assistant.example.com/api/a2a", {
      method: "POST",
      headers: { "content-type": "application/json", "a2a-version": "1.0", ...headers },
      body: JSON.stringify({ jsonrpc: "2.0", id: "call-1", method, params }),
    }),
  );
}

const asking = (rest: object = {}) => ({
  message: { messageId: "message-1", role: "ROLE_USER", parts: [{ text: QUESTION }], ...rest },
});

async function replyTo(method: string, params: object): Promise<Reply> {
  const response = await call(method, params, { authorization });
  assert.equal(response.status, 200);
  const reply = (await response.json()) as Reply;
  assert.equal(reply.jsonrpc, "2.0");
  assert.equal(reply.id, "call-1");
  return reply;
}

/** The agent's message, and the JSON of the REST API in it. */
async function answerTo(params: object): Promise<{ message: Message; payload: AnswerPayload }> {
  const { result, error } = await replyTo("SendMessage", params);
  assert.ok(result, JSON.stringify(error));
  const message = Message.fromJSON(result.message);
  const [text, data] = message.parts.map(({ content }) => content);
  assert.equal(message.parts.length, 2);
  assert.equal(data?.$case, "data");
  const payload = data?.value as AnswerPayload;
  assert.deepEqual(text, { $case: "text", value: payload.text });
  assert.equal(message.contextId, payload.conversation_id);
  return { message, payload };
}

test("the card is one the SDK reads whole, and it names the route", async () => {
  const json: unknown = await (await getCard()).json();
  const card = AgentCard.fromJSON(json);
  assert.deepEqual(AgentCard.toJSON(card), json);
  assert.equal(card.version, "2.0.0");
  assert.deepEqual(card.supportedInterfaces, [
    { url: `${profile.siteUrl}/api/a2a`, protocolBinding: "JSONRPC", protocolVersion: "1.0", tenant: "" },
  ]);
  assert.deepEqual(
    card.skills.map(({ id, name }: AgentSkill) => ({ id, name })),
    [
      { id: "ask_candidate", name: texts.mcp_tool.title },
    ],
  );
});

test("a message gets the answer with its conversation, and the next one goes on with it", async () => {
  modelGives(chatReply([FACT, GAP]), chatReply([GAP]));
  const first = await answerTo(asking());
  assert.equal(first.payload.text, `${FACT.text}\n${GAP.text}`);
  assert.deepEqual(first.payload.sources, [FACT_SOURCE]);
  const { contextId } = first.message;
  const next = await answerTo(asking({ contextId }));
  assert.equal(next.message.contextId, contextId);
  assert.equal((await store().loadConversation(contextId))?.turns.length, 2);
});

test("a paused assistant is a JSON-RPC error that holds its code", async () => {
  modelGives();
  await store().setPaused(true);
  try {
    const { result, error } = await replyTo("SendMessage", asking());
    assert.equal(result, undefined);
    const { message } = ERRORS.agent_paused;
    assert.deepEqual(error, { code: -32000, message, data: { code: "agent_paused", message } });
  } finally {
    await store().setPaused(false);
  }
});

test("a message without words is an error that names its parts", async () => {
  modelGives();
  const { error } = await replyTo("SendMessage", asking({ parts: [{ text: " " }] }));
  const message = 'The field "parts" is empty.';
  assert.deepEqual(error, { code: -32000, message, data: { code: "invalid_request", message, field: "parts" } });
});

test("a message without a token is 401", async () => {
  const response = await call("SendMessage", asking(), {});
  assert.equal(response.status, 401);
  assert.equal(((await response.json()) as { code: string }).code, "missing_credential");
});

test("a method that is not served is the protocol's own error", async () => {
  assert.equal((await replyTo("Unknown", {})).error?.code, -32601);
  assert.equal((await replyTo("SendStreamingMessage", asking())).error?.code, -32004);
});
