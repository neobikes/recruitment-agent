import { z } from "zod";
import { candidate } from "../../../candidate/index.ts";
import { authenticateApi } from "../../../lib/auth.ts";
import { ownConversation, refusalOf } from "../../../lib/conversation.ts";
import { errorResponse } from "../../../lib/errors.ts";
import { versionAt } from "../../../lib/ratings.ts";
import { readingOf } from "../../../lib/speech.ts";
import { type GateResult, store } from "../../../lib/store.ts";
import type { Conversation, ReadRequest } from "../../../lib/types.ts";
import { readAloud, voiceError, VoiceFailed } from "../../../lib/voice.ts";

export const maxDuration = 60;

/** Strict: a body that brings a text of its own is refused. */
const bodySchema = z.strictObject({
  conversation_id: z.string(),
  turn: z.int().nonnegative(),
  concise: z.boolean(),
  friendly: z.boolean(),
}) satisfies z.ZodType<ReadRequest>;

// POST /api/read { conversation_id, turn, concise, friendly }: that version of the answer of that turn, read aloud, as lines of
// `VoiceLine`. It reads nothing but an answer that stands in a conversation of the recipient. Only the chat's page offers it,
// so the session cookie alone is read. It takes a place in the minute and none of the questions of the day.
export async function POST(request: Request): Promise<Response> {
  const auth = await authenticateApi(request, { from: "cookie" });
  if (!auth.ok) return errorResponse(auth.code);

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return errorResponse("invalid_request");
  const { conversation_id: conversationId, turn, concise, friendly } = body.data;

  let gate: GateResult;
  let conversation: Conversation | null;
  try {
    gate = await store().gate(auth.recipient, Date.now());
    if (gate.state === "paused") return errorResponse("agent_paused");
    if (gate.state === "limited") return errorResponse("rate_limited", { retryAfterS: gate.retryAfterS });
    conversation = await ownConversation(conversationId, auth.recipient);
  } catch (error) {
    return errorResponse(refusalOf(error).code);
  }
  if (conversation === null) return errorResponse("conversation_not_found");
  const answer = versionAt(conversation, turn, { concise, friendly });
  const sentences = answer === null ? [] : readingOf(answer, candidate.texts).map(({ said }) => said);
  if (answer === null || sentences.length === 0) return errorResponse("invalid_request");

  try {
    const lines = await readAloud(sentences, answer.language, request.signal);
    return new Response(lines, {
      headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (!(error instanceof VoiceFailed)) throw error;
    // The page gives up by itself after 4 seconds, so a row of these lines tells of a slow voice.
    if (request.signal.aborted) console.error("a reading was left before its first sound");
    else console.error(`a reading failed: elevenlabs, status ${error.status ?? "none"}`);
    return voiceError(error.code);
  }
}
