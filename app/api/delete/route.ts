import { z } from "zod";
import {
  authenticateApi,
  CONVERSATION_COOKIE,
  cookieValue,
  deleteCookie,
  TALK_COOKIE_PREFIX,
} from "../../../lib/auth.ts";
import { readBody } from "../../../lib/body.ts";
import { deleteTalk } from "../../../lib/delete-talk.ts";
import { errorResponse } from "../../../lib/errors.ts";

const bodySchema = z.object({ conversation_id: z.string() });

// POST /api/delete { conversation_id }: the conversation goes, with its ratings. Only the chat's page offers it, so the
// session cookie alone is read and a program's token is none.
export async function POST(request: Request): Promise<Response> {
  const auth = await authenticateApi(request, { from: "cookie" });
  if (!auth.ok) return errorResponse(auth.code);

  const body = await readBody(request, bodySchema);
  if (!body.ok) return body.response;

  const id = body.data.conversation_id;
  const talkCookie = `${TALK_COOKIE_PREFIX}${id}`;
  const outcome = await deleteTalk(id, auth.recipient, cookieValue(request, talkCookie) !== null);
  if (!outcome.ok) return errorResponse(outcome.code);

  const headers = new Headers({ "Set-Cookie": deleteCookie(talkCookie) });
  if (cookieValue(request, CONVERSATION_COOKIE) === id) headers.append("Set-Cookie", deleteCookie(CONVERSATION_COOKIE));
  return new Response(null, { status: 204, headers });
}
