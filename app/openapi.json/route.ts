import { candidate } from "../../candidate/index.ts";
import { type AgentErrorCode, ERRORS } from "../../lib/errors.ts";
import { CONVERSATION_MAX_TURNS, DAY_LIMIT, MESSAGE_MAX_CHARS, MIND_MAX_CHARS, MINUTE_LIMIT } from "../../lib/limits.ts";
import type {
  AnswerLink,
  AnswerPayload,
  AnswerStatus,
  ChatRequest,
  Language,
} from "../../lib/types.ts";

// GET /openapi.json: the OpenAPI 3.1 description of what a program sends and gets. Public: it holds no secret. The
// properties of an answer are typed by its keys, so a field added to the answer and not here does not compile.

type Schema = Record<string, unknown>;
type Properties<T> = Record<keyof T, Schema>;
type Payload<Key extends keyof AnswerPayload> = NonNullable<AnswerPayload[Key]>;

const { profile, texts } = candidate;

/** An object that always has every one of its properties, but for those in `optional`. */
function object<T>(properties: Properties<T>, rest: Schema = {}, optional: readonly (keyof T)[] = []): Schema {
  const required = (Object.keys(properties) as (keyof T)[]).filter((key) => !optional.includes(key));
  return { type: "object", required, properties, ...rest };
}

function text(description?: string): Schema {
  return description === undefined ? { type: "string" } : { type: "string", description };
}

function list(items: Schema, description: string): Schema {
  return { type: "array", items, description };
}

const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: Schema) => ({ "application/json": { schema } });

const ALL_CODES = Object.keys(ERRORS) as AgentErrorCode[];
/** The codes whose answer says how long to wait. */
const LIMIT_CODES: readonly AgentErrorCode[] = ["rate_limited", "quota_exhausted"];
const TOKEN_CODES: readonly AgentErrorCode[] = [
  "invalid_request",
  "missing_credential",
  "invalid_credential",
  "revoked_credential",
  "origin_not_allowed",
  "service_unavailable",
];

function errorResponses(codes: readonly AgentErrorCode[]): Record<string, unknown> {
  return Object.fromEntries(
    [...new Set(codes.map((code) => ERRORS[code].status))].map((status) => {
      const here = codes.filter((code) => ERRORS[code].status === status);
      const limited = here.some((code) => LIMIT_CODES.includes(code));
      const headers = {
        ...(status === 401 && { "WWW-Authenticate": { description: "Bearer challenge.", schema: text() } }),
        ...(limited && { "Retry-After": { description: "Seconds to wait.", schema: { type: "integer", minimum: 1 } } }),
      };
      return [
        String(status),
        {
          description: here.map((code) => `${code}: ${ERRORS[code].message}`).join(" "),
          headers,
          content: json(ref(limited ? "LimitError" : "Error")),
        },
      ];
    }),
  );
}

const answerPayload = object<AnswerPayload>(
  {
    status: {
      type: "string",
      enum: ["answered", "unknown", "declined"] satisfies AnswerStatus[],
      description:
        "answered: at least one part has an answer, or what was asked for is in links; unknown: the approved text answers no part; declined: only a fixed sentence that gives nothing asked for, such as a greeting, a refusal or a topic for a talk with the candidate.",
    },
    text: text("The whole answer as plain text. A link it speaks of stands in links."),
    sources: list(
      object<Payload<"sources">[number]>({
        id: { type: "integer", description: "The number of the part of the approved text." },
        title: text(),
        quote: text("A verbatim quote of the approved text."),
      }),
      "What the answer rests on.",
    ),
    conversation_id: text("Send it with the next message to go on with this conversation."),
    language: { type: "string", enum: ["pl", "en"] satisfies Language[] },
    missing: list(text(), "The parts of the question that the approved text does not answer."),
    estimate: object<Payload<"estimate">>(
      { label: text("Says whose estimate it is. Show it with the text."), text: text() },
      { type: ["object", "null"], description: "The assistant's own estimate, or null." },
    ),
    links: list(object<AnswerLink>({ label: text(), url: text() }), "Pages that belong to the answer."),
    ai_generated: { type: "boolean", const: true, description: "The answer is written by an AI program." },
    concise: { type: "boolean", description: "The concise of the message, as it was sent; absent without one." },
    mind: {
      type: "boolean",
      description: "true: the message had a note in mind; false: it was empty. Absent when the message had no mind.",
    },
  },
  {},
  ["concise", "mind"],
);

const chatRequest: Schema = {
  type: "object",
  required: ["message"] satisfies (keyof ChatRequest)[],
  properties: {
    message: {
      type: "string",
      maxLength: MESSAGE_MAX_CHARS,
      description: `A question about the candidate, up to ${MESSAGE_MAX_CHARS} characters.`,
    },
    conversation_id: text(
      `The conversation_id of a previous answer, to go on with that conversation, up to ${CONVERSATION_MAX_TURNS} messages.`,
    ),
    concise: {
      type: "boolean",
      description: "A shorter answer. It changes the form alone: every fact still has its quote, checked in the same way.",
    },
    mind: {
      type: "string",
      maxLength: MIND_MAX_CHARS,
      description: `A note for this answer to bear in mind, up to ${MIND_MAX_CHARS} characters. It may change the language, the focus and the depth, never a fact, and it is kept with the conversation.`,
    },
  } satisfies Properties<ChatRequest>,
};

const tokenAnswer: Schema = {
  oneOf: [
    object({
      state: { type: "string", const: "revealed" },
      agent_token: text("The bearer token of POST /api/chat, of the MCP server at /api/mcp and of the A2A agent at /api/a2a."),
      remaining: { type: "integer", minimum: 0, description: "How many more times this link gives the token." },
      expires_at: { type: "integer", description: "The end of the token, in Unix seconds." },
    }),
    object(
      { state: { type: "string", const: "used_up" } },
      { description: "The link has given the token as many times as it could." },
    ),
    object({ state: { type: "string", const: "expired" } }, { description: "The link has expired." }),
  ],
};

const description = {
  openapi: "3.1.0",
  info: { title: texts.openapi_title, version: "2.0.0", description: texts.openapi_description },
  servers: [{ url: profile.siteUrl }],
  security: [{ bearer: [] }],
  paths: {
    "/api/chat": {
      post: {
        operationId: "askCandidate",
        summary: "Ask about the candidate",
        description: `One token may send ${MINUTE_LIMIT} messages a minute and ${DAY_LIMIT} a day.`,
        requestBody: { required: true, content: json(chatRequest) },
        responses: {
          "200": { description: "The answer.", content: json(ref("AnswerPayload")) },
          ...errorResponses(ALL_CODES),
        },
      },
    },
    "/api/token": {
      post: {
        operationId: "revealToken",
        summary: "Get the bearer token with the code of a link",
        description: "Each call that gives the token uses one of the times the link may do so.",
        security: [],
        requestBody: {
          required: true,
          content: json(object({ code: text("What follows # in the link from the e-mail.") })),
        },
        responses: {
          "200": { description: "The token, or why there is none.", content: json(ref("TokenAnswer")) },
          ...errorResponses(TOKEN_CODES),
        },
      },
    },
  },
  components: {
    securitySchemes: { bearer: { type: "http", scheme: "bearer", description: "The token of a program." } },
    schemas: {
      AnswerPayload: answerPayload,
      TokenAnswer: tokenAnswer,
      Error: object({
        code: { type: "string", enum: ALL_CODES.filter((code) => !LIMIT_CODES.includes(code)) },
        message: text(),
      }),
      LimitError: object({
        code: { type: "string", enum: LIMIT_CODES },
        message: text(),
        retry_after: { type: "integer", minimum: 1, description: "Seconds to wait." },
      }),
    },
  },
};

export function GET(): Response {
  return Response.json(description);
}
