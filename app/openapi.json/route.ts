import { z } from "zod";
import { candidate } from "../../candidate/index.ts";
import { answerSchema, requestFields } from "../../lib/api-schema.ts";
import { type AgentErrorCode, ERRORS } from "../../lib/errors.ts";
import { DAY_LIMIT, MINUTE_LIMIT } from "../../lib/limits.ts";

// GET /openapi.json: the OpenAPI 3.1 description of what a program sends and gets. Public: it holds no secret.

type Schema = Record<string, unknown>;

const { profile, texts } = candidate;

/** An object that always has every one of its properties, but for those in `optional`. */
function object(properties: Record<string, Schema>, rest: Schema = {}, optional: readonly string[] = []): Schema {
  const required = Object.keys(properties).filter((key) => !optional.includes(key));
  return { type: "object", required, properties, ...rest };
}

function text(description?: string): Schema {
  return description === undefined ? { type: "string" } : { type: "string", description };
}

/** Without the mark of the dialect, which is the one OpenAPI 3.1 takes anyway. */
function described(schema: z.ZodType): Schema {
  const { $schema: _, ...rest } = z.toJSONSchema(schema, { io: "input" });
  return rest;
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
  externalDocs: { description: "The same for a person, and the data notice.", url: `${profile.siteUrl}/docs?lang=en` },
  servers: [{ url: profile.siteUrl }],
  security: [{ bearer: [] }],
  paths: {
    "/api/chat": {
      post: {
        operationId: "askCandidate",
        summary: "Ask about the candidate",
        description: `One token may send ${MINUTE_LIMIT} messages a minute and ${DAY_LIMIT} a day.`,
        requestBody: { required: true, content: json(described(z.object(requestFields))) },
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
      AnswerPayload: described(answerSchema),
      TokenAnswer: tokenAnswer,
      Error: object({
        code: { type: "string", enum: ALL_CODES.filter((code) => !LIMIT_CODES.includes(code)) },
        message: text(),
        field: text("The name of the field that is wrong, when one field is to blame for an invalid_request."),
      }, {}, ["field"]),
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
