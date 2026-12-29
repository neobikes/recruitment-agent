import "server-only";
import { z } from "zod";
import { requiredEnv } from "./env.ts";
import type { Language, VoiceErrorCode, VoiceLine } from "./types.ts";
import { beginningsOf, joined, linesOf, VOICE_SAMPLE_RATE } from "./voice-lines.ts";

// An answer read aloud by a voice of ElevenLabs. Nothing is stored here, and ElevenLabs' own words are never logged or passed
// on: an error of theirs can hold the key and the text.

const CALL_TIMEOUT_MS = 50_000;
/** Magdalena, of ElevenLabs' library: a voice of a paid plan. */
const VOICE = "fEfGdiGJK4l3imI70mtC";
const MODEL = "eleven_v4";
const URL_OF_VOICE = `https://api.elevenlabs.io/v1/text-to-speech/${VOICE}/stream/with-timestamps?output_format=pcm_${VOICE_SAMPLE_RATE}`;
/** Of the key, the credits and the plan. */
const REFUSALS: readonly number[] = [401, 402, 403];

const ERRORS: Record<VoiceErrorCode, { status: number; message: string }> = {
  voice_refused: { status: 503, message: "The voice is not available." },
  voice_failed: { status: 502, message: "The voice could not read the answer." },
};

export function voiceError(code: VoiceErrorCode): Response {
  const { status, message } = ERRORS[code];
  return Response.json({ code, message }, { status });
}

/** The voice gave no sound; `status` is that of ElevenLabs' answer, or null when there was none. */
export class VoiceFailed extends Error {
  readonly status: number | null;
  constructor(status: number | null) {
    super("voice failed");
    this.name = "VoiceFailed";
    this.status = status;
  }
  get code(): VoiceErrorCode {
    return this.status !== null && REFUSALS.includes(this.status) ? "voice_refused" : "voice_failed";
  }
}

const chunkSchema = z.object({
  audio_base64: z.string(),
  alignment: z.object({ character_start_times_seconds: z.array(z.number()) }).nullish(),
});

async function* voiceLines(body: ReadableStream<Uint8Array>, sentences: readonly string[]): AsyncGenerator<VoiceLine> {
  const beginnings = beginningsOf(sentences);
  for await (const line of linesOf(body)) {
    const { audio_base64: sound, alignment } = chunkSchema.parse(JSON.parse(line));
    const begins = beginnings.take(alignment?.character_start_times_seconds ?? []);
    if (sound !== "" || begins.length > 0) yield { sound, begins };
  }
  if (!beginnings.haveAllBegun()) throw new Error("the voice ended before the text");
  yield { whole: true };
}

/**
 * The sound of `sentences` as it is made, in lines of `VoiceLine`. A reading that breaks off ends without its last line. When
 * `visitor` is aborted, or the stream is cancelled, ElevenLabs' work ends too.
 */
export async function readAloud(
  sentences: readonly string[],
  language: Language,
  visitor: AbortSignal,
): Promise<ReadableStream<Uint8Array>> {
  const key = requiredEnv("AGENT_ELEVENLABS_API_KEY");
  const left = new AbortController();
  let body: ReadableStream<Uint8Array> | null = null;
  let status: number | null = null;
  try {
    const response = await fetch(URL_OF_VOICE, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ text: joined(sentences), model_id: MODEL, language_code: language }),
      signal: AbortSignal.any([visitor, left.signal, AbortSignal.timeout(CALL_TIMEOUT_MS)]),
    });
    status = response.status;
    if (response.ok) body = response.body;
    else await response.body?.cancel();
  } catch {
    throw new VoiceFailed(status);
  }
  if (body === null) throw new VoiceFailed(status);

  const lines = voiceLines(body, sentences);
  const encoder = new TextEncoder();
  return new ReadableStream({
    async pull(controller) {
      try {
        const { done, value } = await lines.next();
        if (done) controller.close();
        else controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
      } catch {
        if (visitor.aborted || left.signal.aborted) return;
        console.error("a reading broke off: elevenlabs");
        controller.close();
      }
    },
    cancel() {
      left.abort();
    },
  });
}
