import assert from "node:assert/strict";
import { test } from "node:test";
import { Message } from "@a2a-js/sdk";
import { POST as postA2a } from "../app/api/a2a/route.ts";
import { POST as postChat } from "../app/api/chat/route.ts";
import { POST as postMcp } from "../app/api/mcp/route.ts";
import { GET as getDescription } from "../app/openapi.json/route.ts";
import { store } from "../lib/store.ts";
import type { AnswerPayload } from "../lib/types.ts";
import { chatReply, FACT, modelGives, tokenOf } from "./anthropic.ts";

const QUESTION = "Czym się zajmuje ta osoba?";
const NOTE = "mów technicznie";
const MANNER_KEYS = ["concise", "mind"];
/** The keys of an answer to a message that sends neither of the two fields. */
const PLAIN_KEYS = [
  "status",
  "text",
  "sources",
  "conversation_id",
  "language",
  "missing",
  "estimate",
  "links",
  "ai_generated",
  "suggestions",
];

function post(path: string, body: object, headers: Record<string, string> = {}): Request {
  return new Request(`https://assistant.example.com${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${tokenOf("program")}`, "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

const askRest = (fields: object) => postChat(post("/api/chat", { message: QUESTION, ...fields }));

interface RpcReply<T> {
  result?: T;
  error?: { code: number; message: string; data?: unknown };
}

type ToolResult = { content: { text: string }[]; isError?: boolean };

/** The reply of the MCP server, whether it came as JSON or as one event of a stream. */
async function callTool(name: string, args: object): Promise<RpcReply<ToolResult>> {
  const response = await postMcp(
    post(
      "/api/mcp",
      { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } },
      { accept: "application/json, text/event-stream" },
    ),
  );
  const body = await response.text();
  return JSON.parse(/^data: (.*)$/m.exec(body)?.[1] ?? body) as RpcReply<ToolResult>;
}

async function askA2a(metadata: object): Promise<RpcReply<{ message: unknown }>> {
  const message = { messageId: "message-1", role: "ROLE_USER", parts: [{ text: QUESTION }], metadata };
  const response = await postA2a(
    post("/api/a2a", { jsonrpc: "2.0", id: 1, method: "SendMessage", params: { message } }, { "a2a-version": "1.0" }),
  );
  return (await response.json()) as RpcReply<{ message: unknown }>;
}

async function toolAnswers(name: string, args: object): Promise<AnswerPayload> {
  const { result, error } = await callTool(name, args);
  assert.ok(result && !result.isError, JSON.stringify(result ?? error));
  return JSON.parse(result.content[0].text) as AnswerPayload;
}

/** Every way a program has, each giving the answer to a message sent with `fields`. */
const WAYS: Record<string, (fields: object) => Promise<AnswerPayload>> = {
  REST: async (fields) => {
    const response = await askRest(fields);
    assert.equal(response.status, 200);
    return (await response.json()) as AnswerPayload;
  },
  MCP: (fields) => toolAnswers("ask_candidate", { question: QUESTION, ...fields }),
  A2A: async (fields) => {
    const { result, error } = await askA2a(fields);
    assert.ok(result, JSON.stringify(error));
    const content = Message.fromJSON(result.message).parts[1].content;
    assert.equal(content?.$case, "data");
    return content?.value as AnswerPayload;
  },
};

for (const [way, answerTo] of Object.entries(WAYS)) {
  /** The fields an answer repeats; its other keys are those of a plain one. */
  async function repeatedOf(fields: object): Promise<object> {
    modelGives(chatReply([FACT]));
    const answer = await answerTo(fields);
    const entries = Object.entries(answer);
    assert.deepEqual(
      entries.map(([key]) => key).filter((key) => !MANNER_KEYS.includes(key)),
      PLAIN_KEYS,
    );
    return Object.fromEntries(entries.filter(([key]) => MANNER_KEYS.includes(key)));
  }

  test(`${way} takes the two fields, and the answer repeats each that was sent`, async () => {
    modelGives(chatReply([FACT]));
    const { conversation_id, concise, mind } = await answerTo({ concise: true, mind: NOTE });
    assert.deepEqual({ concise, mind }, { concise: true, mind: true });
    const turn = (await store().loadConversation(conversation_id))?.turns[0];
    assert.deepEqual(turn?.style, { concise: true, friendly: false });
    assert.equal(turn?.mind, NOTE);

    assert.deepEqual(await repeatedOf({ concise: false }), { concise: false });
    assert.deepEqual(await repeatedOf({ mind: " " }), { mind: false });
  });

  test(`${way} answers a message that still sends a field of the version before as if it did not`, async () => {
    for (const fields of [{}, { friendly: true, mode: "process" }, { friendly: 1, mode: [] }]) {
      assert.deepEqual(await repeatedOf(fields), {}, JSON.stringify(fields));
      modelGives(chatReply([FACT]));
      const { conversation_id } = await answerTo(fields);
      const turn = (await store().loadConversation(conversation_id))?.turns[0];
      assert.deepEqual([turn?.mode, turn?.style], ["chat", { concise: false, friendly: false }]);
    }
  });
}

test("a field of a wrong type is refused before the model is called", async () => {
  const requests = modelGives();
  const wrong = [
    [{ concise: "true" }, "concise", "must be true or false"],
    [{ mind: true }, "mind", "must be a string"],
  ] as const;
  const invalid = (field: string, problem: string) => ({
    code: "invalid_request",
    message: `The field "${field}" ${problem}.`,
    field,
  });
  for (const [fields, name, problem] of wrong) {
    const response = await askRest(fields);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), invalid(name, problem));

    const data = invalid(`metadata.${name}`, problem);
    assert.deepEqual((await askA2a(fields)).error, { code: -32000, message: data.message, data });

    // The arguments of a tool are checked by the protocol's library, against the schema the tool shows, and it names the field.
    const { result, error } = await callTool("ask_candidate", { question: QUESTION, ...fields });
    assert.match(JSON.stringify(error ?? (result?.isError && result)), new RegExp(name));
  }
  assert.equal(requests.length, 0);
});

interface Described {
  required: string[];
  properties: Record<string, { type: string }>;
}

test("the description names the two fields as optional, in a message and in an answer", async () => {
  const { paths, components } = (await (await getDescription()).json()) as {
    paths: Record<string, { post: { requestBody: { content: { "application/json": { schema: Described } } } } }>;
    components: { schemas: { AnswerPayload: Described } };
  };
  const asked = paths["/api/chat"].post.requestBody.content["application/json"].schema;
  const answer = components.schemas.AnswerPayload;
  const typesIn = ({ properties }: Described) => MANNER_KEYS.map((key) => properties[key]?.type);
  assert.deepEqual(typesIn(asked), ["boolean", "string"]);
  assert.deepEqual(typesIn(answer), ["boolean", "boolean"]);
  assert.deepEqual(asked.required, ["message"]);
  assert.deepEqual([...answer.required, "suggestions"], PLAIN_KEYS);
});
