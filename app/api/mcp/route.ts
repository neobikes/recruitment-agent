import { createMcpHandler } from "mcp-handler";
// With its extension, because plain Node, which runs the tests, does not find `next/server`.
import { after } from "next/server.js";
import { z } from "zod";
import { candidate } from "../../../candidate/index.ts";
import { authenticateApi, isSameOrigin } from "../../../lib/auth.ts";
import { type AgentErrorCode, ERRORS, errorResponse } from "../../../lib/errors.ts";
import { runTurn, toAnswerPayload, type TurnInput } from "../../../lib/turn.ts";

// The assistant as an MCP server: one tool over Streamable HTTP, stateless, answering with the JSON of
// POST /api/chat. The credential is the same token, in `Authorization: Bearer <TOKEN>`; no cookie is read. There is no
// OAuth, and the library's own wrapper would advertise addresses of it that do not exist, so the token is checked here.
//
// List the tools:
//
//   curl -sS <SITE>/api/mcp \
//     -H "Authorization: Bearer <TOKEN>" \
//     -H "Content-Type: application/json" \
//     -H "Accept: application/json, text/event-stream" \
//     -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'

export const maxDuration = 120;

const MAX_BODY_BYTES = 65_536;

const { profile, texts } = candidate;

function jsonContent(value: unknown) {
  return [{ type: "text" as const, text: JSON.stringify(value) }];
}

function errorResult(code: AgentErrorCode, retryAfterS?: number) {
  const retry = retryAfterS === undefined ? {} : { retry_after: Math.max(1, Math.ceil(retryAfterS)) };
  return { isError: true as const, content: jsonContent({ code, message: ERRORS[code].message, ...retry }) };
}

async function toolResult(recipient: string | undefined, input: Omit<TurnInput, "recipient" | "channel" | "later">) {
  if (recipient === undefined) return errorResult("missing_credential");
  try {
    const outcome = await runTurn({ recipient, channel: "mcp", later: after, ...input });
    if (!outcome.ok) return errorResult(outcome.code, outcome.retryAfterS);
    return { content: jsonContent(toAnswerPayload(outcome.payload, input.manner)) };
  } catch (error) {
    // The name alone: the rest of an error can carry the question or the whole prompt.
    console.error(`a tool failed: ${error instanceof Error ? error.name : typeof error}`);
    return errorResult("service_unavailable");
  }
}

const handler = createMcpHandler(
  (server) => {
    server.registerTool(
      "ask_candidate",
      {
        ...texts.mcp_tool,
        inputSchema: z.object({
          question: z.string(),
          conversation_id: z.string().optional(),
          concise: z.boolean().optional(),
          mind: z.string().optional(),
        }),
      },
      ({ question, conversation_id, ...manner }, ctx) =>
        toolResult(ctx.http?.authInfo?.clientId, {
          message: question,
          conversationId: conversation_id ?? null,
          manner,
        }),
    );
  },
  { serverInfo: { name: `${profile.slug}-recruitment-agent`, version: "2.0.0" }, maxSubscriptions: 0 },
);

async function handle(request: Request): Promise<Response> {
  // A program sends no Origin; a page of another site does.
  if (request.headers.has("origin") && !isSameOrigin(request)) return errorResponse("origin_not_allowed");
  const length = request.headers.get("content-length");
  if (length !== null && Number(length) > MAX_BODY_BYTES) return errorResponse("message_too_long");

  const auth = await authenticateApi(request, { from: "header" });
  if (!auth.ok) return errorResponse(auth.code);

  request.auth = { token: auth.token, clientId: auth.recipient, scopes: [], expiresAt: auth.exp };
  return handler(request);
}

export { handle as DELETE, handle as GET, handle as POST };
