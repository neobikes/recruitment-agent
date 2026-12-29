import { z } from "zod";
import { authenticateApi } from "../../../lib/auth.ts";
import { errorResponse } from "../../../lib/errors.ts";
import { runRestyle } from "../../../lib/restyle-turn.ts";
import type { RestyleRequest } from "../../../lib/types.ts";

export const maxDuration = 120;

const bodySchema = z.object({
  conversation_id: z.string(),
  turn: z.int().nonnegative(),
  concise: z.boolean(),
}) satisfies z.ZodType<RestyleRequest>;

// POST /api/restyle { conversation_id, turn, concise }: the answer of that turn in that style. Only the chat's
// page offers it, so the session cookie alone is read and a program's token is none.
export async function POST(request: Request): Promise<Response> {
  const auth = await authenticateApi(request, { from: "cookie" });
  if (!auth.ok) return errorResponse(auth.code);

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return errorResponse("invalid_request");

  const { conversation_id: conversationId, turn: place, concise } = body.data;
  const outcome = await runRestyle({ recipient: auth.recipient, conversationId, place, concise });
  if (!outcome.ok) return errorResponse(outcome.code, { retryAfterS: outcome.retryAfterS });
  return Response.json(outcome.payload);
}
