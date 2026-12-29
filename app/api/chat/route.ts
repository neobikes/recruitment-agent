// With its extension, because plain Node, which runs the tests, does not find `next/server`.
import { after } from "next/server.js";
import { z } from "zod";
import {
  authenticateApi,
  CONVERSATION_COOKIE,
  deleteCookie,
  isSameOrigin,
  setCookie,
  TALK_COOKIE_PREFIX,
} from "../../../lib/auth.ts";
import { errorResponse } from "../../../lib/errors.ts";
import { mannerSchema, runTurn, toAnswerPayload } from "../../../lib/turn.ts";

export const maxDuration = 120;

const bodySchema = mannerSchema.extend({
  message: z.string(),
  conversation_id: z.string().nullish(),
});

// POST /api/chat { message, conversation_id?, concise?, mind? }; any other field is passed over. The credential is read first, so a
// request without one is 401 whatever its body. A program, which sends a token, gets the documented `AnswerPayload`; the
// browser, which sends the session cookie, gets the whole `Answer`, the conversation cookie and the one that keeps the conversation in its list.
export async function POST(request: Request): Promise<Response> {
  const auth = await authenticateApi(request, { from: "either" });
  if (!auth.ok) return errorResponse(auth.code);

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return errorResponse("invalid_request");
  }
  const body = bodySchema.safeParse(json);
  if (!body.success) return errorResponse("invalid_request");

  const outcome = await runTurn({
    recipient: auth.recipient,
    channel: auth.via === "bearer" ? "api" : "web",
    message: body.data.message,
    conversationId: body.data.conversation_id ?? null,
    manner: body.data,
    later: after,
  });
  if (!outcome.ok) return errorResponse(outcome.code, { retryAfterS: outcome.retryAfterS });

  const { payload, endS } = outcome;
  if (auth.via === "bearer") return Response.json(toAnswerPayload(payload, body.data));
  const headers = new Headers();
  headers.append("Set-Cookie", setCookie(CONVERSATION_COOKIE, payload.conversation_id, auth.exp));
  headers.append(
    "Set-Cookie",
    setCookie(`${TALK_COOKIE_PREFIX}${payload.conversation_id}`, "1", Math.min(endS, auth.exp)),
  );
  return Response.json(payload, { headers });
}

// DELETE /api/chat: the browser leaves its conversation, so that a reload does not bring it back. The conversation
// itself stays in the store until its own end, and in the browser's list.
export async function DELETE(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return errorResponse("origin_not_allowed");
  return new Response(null, { status: 204, headers: { "Set-Cookie": deleteCookie(CONVERSATION_COOKIE) } });
}
