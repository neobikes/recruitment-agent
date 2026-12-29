import { z } from "zod";
import { authenticateApi } from "../../../lib/auth.ts";
import { dictate, dictationError, EngineFailed } from "../../../lib/dictation.ts";
import { errorResponse } from "../../../lib/errors.ts";
import { type GateResult, store, StoreUnavailable } from "../../../lib/store.ts";
import type { DictatedText, Engine } from "../../../lib/types.ts";
import { wavSeconds } from "../../../lib/wav.ts";

export const maxDuration = 60;

const MAX_BYTES = 4_000_000;
const MIN_SECONDS = 0.5;
/** The page ends a recording at two minutes; the second more is for one it ends late. */
const MAX_SECONDS = 121;

const engineSchema = z.enum(["microsoft", "elevenlabs"]) satisfies z.ZodType<Engine>;

// POST /api/dictate?engine=microsoft|elevenlabs with the bytes of a PCM WAV: its text, for the visitor to check and send.
// Only the chat's page offers it, so the session cookie alone is read. It takes a place in the minute and none of the
// questions of the day.
export async function POST(request: Request): Promise<Response> {
  const auth = await authenticateApi(request, { from: "cookie" });
  if (!auth.ok) return errorResponse(auth.code);

  const engine = engineSchema.safeParse(new URL(request.url).searchParams.get("engine"));
  if (!engine.success) return errorResponse("invalid_request");

  let gate: GateResult;
  try {
    gate = await store().gate(auth.recipient, Date.now());
  } catch (error) {
    if (error instanceof StoreUnavailable) return errorResponse("service_unavailable");
    throw error;
  }
  if (gate.state === "paused") return errorResponse("agent_paused");
  if (gate.state === "limited") return errorResponse("rate_limited", { retryAfterS: gate.retryAfterS });

  const wav = new Uint8Array(await request.arrayBuffer());
  if (wav.length > MAX_BYTES) return dictationError("recording_too_long");
  const seconds = wavSeconds(wav);
  if (seconds === null) return dictationError("not_a_recording");
  if (seconds > MAX_SECONDS) return dictationError("recording_too_long");
  if (seconds < MIN_SECONDS) return dictationError("nothing_heard");

  try {
    const text = await dictate(engine.data, wav);
    return text === null ? dictationError("nothing_heard") : Response.json({ text } satisfies DictatedText);
  } catch (error) {
    if (!(error instanceof EngineFailed)) throw error;
    console.error(`a dictation failed: ${error.engine}, status ${error.status ?? "none"}`);
    return dictationError("engine_failed");
  }
}
