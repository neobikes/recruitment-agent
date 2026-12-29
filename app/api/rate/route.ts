// With its extension, because plain Node, which runs the tests, does not find `next/server`.
import { after } from "next/server.js";
import { z } from "zod";
import { authenticateApi } from "../../../lib/auth.ts";
import { errorResponse } from "../../../lib/errors.ts";
import { runRate } from "../../../lib/rate-turn.ts";
import type { RateRequest } from "../../../lib/types.ts";

const bodySchema = z.object({
  conversation_id: z.string(),
  turn: z.int().nonnegative(),
  concise: z.boolean(),
  friendly: z.boolean(),
  thumb: z.enum(["up", "down"]).nullable(),
  comment: z.string().nullish(),
}) satisfies z.ZodType<RateRequest>;

// POST /api/rate { conversation_id, turn, concise, friendly, thumb, comment? }: what is thought of that version of the
// answer of that turn. Only the chat's page offers it, so the session cookie alone is read and a program's token is none.
export async function POST(request: Request): Promise<Response> {
  const auth = await authenticateApi(request, { from: "cookie" });
  if (!auth.ok) return errorResponse(auth.code);

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return errorResponse("invalid_request");

  const { conversation_id: conversationId, turn, concise, friendly, thumb, comment = null } = body.data;
  const style = { concise, friendly };
  const outcome = await runRate({ recipient: auth.recipient, conversationId, turn, style, thumb, comment, later: after });
  return outcome.ok ? new Response(null, { status: 204 }) : errorResponse(outcome.code);
}
