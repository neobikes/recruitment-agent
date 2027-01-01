import assert from "node:assert/strict";
import { test } from "node:test";
import { POST as postChat } from "../app/api/chat/route.ts";
import { POST as postMcp } from "../app/api/mcp/route.ts";
import { POST as postToken } from "../app/api/token/route.ts";
import { GET as getDescription } from "../app/openapi.json/route.ts";
import { candidate } from "../candidate/index.ts";
import { newLinkId, signHandoverCode } from "../lib/tokens.ts";
import type { AnswerPayload, ChatRequest } from "../lib/types.ts";
import {
  chatReply,
  FACT,
  FACT_SOURCE,
  GAP,
  IN_AN_HOUR,
  modelGives,
  SECRET,
  tokenOf,
} from "./anthropic.ts";
import { type DraftPart, drafted } from "./replies.ts";

const ORIGIN = "https://assistant.example.com";
const QUESTION = "Czym się zajmuje ta osoba i czy zna się na żeglarstwie?";
const { profile, texts } = candidate;
const authorization = `Bearer ${tokenOf("program")}`;

function post(path: string, body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { host: new URL(ORIGIN).host, "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

const callMcp = (method: string, params: object, headers: Record<string, string>) =>
  postMcp(
    post(
      "/api/mcp",
      { jsonrpc: "2.0", id: 1, method, params },
      { accept: "application/json, text/event-stream", ...headers },
    ),
  );

/** The result of a call, whether it came as JSON or as one event of a stream. */
async function resultOf<T>(method: string, params: object): Promise<T> {
  const response = await callMcp(method, params, { authorization });
  assert.equal(response.status, 200);
  const body = await response.text();
  const stream = response.headers.get("content-type")?.startsWith("text/event-stream");
  const json = stream ? /^data: (.*)$/m.exec(body)?.[1] : body;
  assert.ok(json, body);
  const { result, error } = JSON.parse(json) as { result?: T; error?: unknown };
  assert.ok(result, JSON.stringify(error));
  return result;
}

interface ToolResult {
  content: { type: string; text: string }[];
  structuredContent?: unknown;
  isError?: boolean;
}

const callTool = (name: string, args: Record<string, string>) =>
  resultOf<ToolResult>("tools/call", { name, arguments: args });

async function toolAnswers(name: string, args: Record<string, string>): Promise<AnswerPayload> {
  const { content, structuredContent, isError } = await callTool(name, args);
  assert.ok(!isError, content[0].text);
  assert.equal(content.length, 1);
  assert.deepEqual(JSON.parse(content[0].text), structuredContent);
  return structuredContent as AnswerPayload;
}

interface Tool {
  name: string;
  title: string;
  description: string;
  annotations: object;
  inputSchema: { properties: Record<string, { description?: string; maxLength?: number }>; required: string[] };
  outputSchema: Schema;
}

test("a program finds the one tool, with the candidate's own description and every field told", async () => {
  const { tools } = await resultOf<{ tools: Tool[] }>("tools/list", {});
  assert.equal(tools.length, 1);
  const [{ name, title, description, annotations, inputSchema, outputSchema }] = tools;
  assert.deepEqual({ name, title, description }, { name: "ask_candidate", ...texts.mcp_tool });
  assert.deepEqual(annotations, { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false });

  const { properties, required } = inputSchema;
  assert.deepEqual(Object.keys(properties), ["question", "conversation_id", "concise", "mind"]);
  assert.deepEqual(required, ["question"]);
  assert.deepEqual([properties.question.maxLength, properties.mind.maxLength], [2000, 300]);

  const told = ({ properties: fields, items, anyOf }: Schema): void => {
    for (const [field, schema] of Object.entries(fields ?? {})) {
      assert.ok(schema.description, field);
      told(schema);
    }
    for (const inner of [...(items ? [items] : []), ...(anyOf ?? [])]) told(inner);
  };
  told(inputSchema);
  told(outputSchema);

  const { components } = (await (await getDescription()).json()) as Description;
  const shown = components.schemas.AnswerPayload;
  assert.deepEqual([outputSchema.properties, outputSchema.required], [shown.properties, shown.required]);
});

test("an empty question is refused by its name, and a longer one than the schema tells by the assistant's own error", async () => {
  modelGives();
  const errorOf = async (question: string) => {
    const { content, isError } = await callTool("ask_candidate", { question });
    assert.equal(isError, true);
    return JSON.parse(content[0].text) as object;
  };
  assert.deepEqual(await errorOf(" "), {
    code: "invalid_request",
    message: 'The field "question" is empty.',
    field: "question",
  });
  assert.deepEqual(await errorOf("a".repeat(2001)), {
    code: "message_too_long",
    message: "The message is longer than 2000 characters.",
  });
});

test("a call without a token is 401", async () => {
  const response = await callMcp("tools/list", {}, {});
  assert.equal(response.status, 401);
  assert.equal(((await response.json()) as { code: string }).code, "missing_credential");
});

test("the tool answers with the JSON of the REST API and goes on with its conversation", async () => {
  modelGives(chatReply([FACT, GAP]), chatReply([GAP]));
  const { conversation_id, suggestions, ...answer } = await toolAnswers("ask_candidate", { question: QUESTION });
  assert.equal(suggestions?.length, 2);
  assert.deepEqual(answer, {
    status: "answered",
    text: `${FACT.text}\n${GAP.text}`,
    sources: [FACT_SOURCE],
    language: "pl",
    missing: [GAP.text],
    estimate: null,
    links: [],
    ai_generated: true,
  });
  const next = await toolAnswers("ask_candidate", { question: QUESTION, conversation_id });
  assert.equal(next.conversation_id, conversation_id);
});

interface Schema {
  description?: string;
  $ref?: string;
  type?: string | string[];
  required?: string[];
  const?: unknown;
  enum?: unknown[];
  oneOf?: Schema[];
  anyOf?: Schema[];
  properties?: Record<string, Schema>;
  items?: Schema;
}

interface Description {
  info: { title: string; description: string; version: string };
  paths: Record<string, { post: { responses: Record<string, { content: { "application/json": { schema: Schema } } }> } }>;
  components: { schemas: Record<string, Schema> };
}

function typeOf(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return Number.isInteger(value) ? "integer" : typeof value;
}

test("a real answer has every key the description requires, and none it does not describe", async () => {
  const description = (await (await getDescription()).json()) as Description;
  assert.deepEqual(description.info, {
    title: texts.openapi_title,
    description: texts.openapi_description,
    version: "2.0.0",
  });

  /** The objects described, and those of them that a real answer below held. */
  const described = new Set<Schema>();
  const met = new Set<Schema>();
  const named = (schema: Schema): Schema =>
    schema.$ref ? description.components.schemas[schema.$ref.replace("#/components/schemas/", "")] : schema;

  function collect(schema: Schema): void {
    const { properties, items, oneOf, anyOf } = named(schema);
    if (properties) described.add(named(schema));
    for (const inner of [...Object.values(properties ?? {}), ...(items ? [items] : []), ...(oneOf ?? anyOf ?? [])]) collect(inner);
  }

  function matches(given: Schema, value: unknown, at: string): void {
    let schema = named(given);
    if (schema.oneOf) {
      const { state } = value as { state: string };
      const variant = schema.oneOf.find(({ properties }) => properties?.state.const === state);
      assert.ok(variant, `${at}: ${state} is not described`);
      schema = variant;
    }
    if (schema.anyOf) {
      const variant = schema.anyOf.find(({ type }) => type === typeOf(value));
      assert.ok(variant, `${at} is ${typeOf(value)}`);
      schema = variant;
    }
    if (schema.const !== undefined) assert.equal(value, schema.const, at);
    if (schema.type) assert.ok([schema.type].flat().includes(typeOf(value)), `${at} is ${typeOf(value)}`);
    if (schema.enum) assert.ok(schema.enum.includes(value), `${at} is ${value}`);
    if (Array.isArray(value)) {
      const { items } = schema;
      assert.ok(items, `${at}: the items are not described`);
      value.forEach((item, index) => matches(items, item, `${at}[${index}]`));
    } else if (value !== null && typeof value === "object") {
      const { properties, required } = schema;
      assert.ok(properties && required, `${at}: the keys are not described`);
      const keys = Object.keys(value);
      assert.deepEqual(required.filter((key) => !keys.includes(key)), [], `${at}: required and absent`);
      assert.deepEqual(keys.filter((key) => !(key in properties)), [], `${at}: not described`);
      met.add(schema);
      for (const [key, inner] of Object.entries(value)) matches(properties[key], inner, `${at}.${key}`);
    }
  }

  const schemaOf = (path: string, status: number): Schema =>
    description.paths[path].post.responses[status].content["application/json"].schema;

  async function answers(path: string, response: Response): Promise<unknown> {
    const answer: unknown = await response.json();
    collect(schemaOf(path, response.status));
    matches(schemaOf(path, response.status), answer, `${path} ${response.status}`);
    return answer;
  }

  const estimate: DraftPart = { ...FACT, type: "estimate", text: "Podobne zadanie jest więc w zasięgu." };
  const { talk } = texts;
  const talkLine = candidate.fragments
    .find(({ id }) => id === talk?.on.fragment)
    ?.lines.find(({ pl }) => talk !== null && pl.includes(talk.on.includes));
  modelGives(
    chatReply([FACT, estimate, GAP], { links: [profile.links[0].id] }),
    chatReply([FACT]),
    ...(talkLine === undefined ? [] : [chatReply([drafted("fact")(talkLine.pl, talkLine.id)])]),
    ...Array.from({ length: 30 }, () => chatReply([GAP])),
  );
  const ask = async (body: ChatRequest) =>
    (await answers("/api/chat", await postChat(post("/api/chat", body, { authorization })))) as AnswerPayload;
  await ask({ message: QUESTION });
  await ask({ message: QUESTION, concise: true, mind: "mów technicznie" });
  if (talkLine === undefined) {
    // No answer about a candidate who offers no day for a talk holds one.
    met.add(named(description.components.schemas.AnswerPayload).properties?.talk ?? assert.fail("no talk is described"));
  } else {
    assert.ok((await ask({ message: "Kiedy możemy porozmawiać?" })).talk);
  }
  await answers("/api/chat", await postChat(post("/api/chat", {}, { authorization })));
  await answers("/api/chat", await postChat(post("/api/chat", { message: QUESTION })));

  // One token asks past the limit of a minute: the only kind of error that says how long to wait.
  const hurried = { authorization: `Bearer ${tokenOf("in-a-hurry")}` };
  let last = 200;
  for (let asked = 1; last === 200; asked += 1) {
    assert.ok(asked <= 31, "the limit of a minute was not met");
    const response = await postChat(post("/api/chat", { message: QUESTION }, hurried));
    last = response.status;
    await answers("/api/chat", response);
  }

  const link = { linkId: newLinkId(), apiRecipient: "program", webRecipient: "people", reveals: 1 };
  const reveal = async (exp: number) =>
    answers("/api/token", await postToken(post("/api/token", { code: signHandoverCode(SECRET, { ...link, exp }) })));
  await reveal(IN_AN_HOUR);
  await reveal(IN_AN_HOUR);
  await reveal(IN_AN_HOUR - 7200);
  await answers("/api/token", await postToken(post("/api/token", { code: "h_wrong" })));

  assert.deepEqual([...described].filter((schema) => !met.has(schema)), []);
});
