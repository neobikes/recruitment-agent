import "server-only";
import { createGateway, transcribe } from "ai";
import { z } from "zod";
import { candidate } from "../candidate/index.ts";
import { requiredEnv } from "./env.ts";
import type { DictationErrorCode, Engine } from "./types.ts";

// A recording turned into text by one of two engines. Nothing is stored here, and an engine's own error is never logged
// or passed on: it can hold the key and the whole recording.

const CALL_TIMEOUT_MS = 50_000;
const MICROSOFT_MODEL = "microsoft/mai-transcribe-2.5";
const ELEVENLABS_URL = "https://api.elevenlabs.io/v1/speech-to-text";
const ELEVENLABS_MODEL = "scribe_v3";

/** What an engine is told to listen for. */
const WORDS: readonly string[] = [
  "Python",
  "TypeScript",
  "JavaScript",
  "AWS",
  "RAG",
  "MCP",
  "REST API",
  "LLM",
  "SaaS",
  "Docker",
  "Kubernetes",
  "CRM",
  "Claude",
  ...candidate.profile.spokenNames,
];

const ERRORS: Record<DictationErrorCode, { status: number; message: string }> = {
  not_a_recording: { status: 415, message: "The body is not a PCM WAV recording." },
  recording_too_long: { status: 413, message: "The recording is longer than 2 minutes." },
  nothing_heard: { status: 422, message: "Nothing can be heard in the recording." },
  engine_failed: { status: 502, message: "The engine could not turn the recording into text." },
};

export function dictationError(code: DictationErrorCode): Response {
  const { status, message } = ERRORS[code];
  return Response.json({ code, message }, { status });
}

/** An engine gave no transcript, for whatever reason; `status` is that of its answer, or null when there was none. */
export class EngineFailed extends Error {
  readonly engine: Engine;
  readonly status: number | null;
  constructor(engine: Engine, status: number | null) {
    super("engine failed");
    this.name = "EngineFailed";
    this.engine = engine;
    this.status = status;
  }
}

function statusOf(error: unknown): number | null {
  return error instanceof Error && "statusCode" in error && typeof error.statusCode === "number"
    ? error.statusCode
    : null;
}

async function microsoftText(wav: Uint8Array<ArrayBuffer>): Promise<string> {
  try {
    const { text } = await transcribe({
      model: createGateway().transcription(MICROSOFT_MODEL),
      audio: wav,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(CALL_TIMEOUT_MS),
      providerOptions: {
        gateway: { zeroDataRetention: true },
        azure: { phraseList: { phrases: [...WORDS] } },
      },
    });
    return text;
  } catch (error) {
    throw new EngineFailed("microsoft", statusOf(error));
  }
}

const transcriptSchema = z.object({ text: z.string() });

async function elevenLabsText(wav: Uint8Array<ArrayBuffer>): Promise<string> {
  const key = requiredEnv("AGENT_ELEVENLABS_API_KEY");
  const body = new FormData();
  body.append("model_id", ELEVENLABS_MODEL);
  body.append("tag_audio_events", "false");
  body.append("timestamps_granularity", "none");
  for (const word of WORDS) body.append("keyterms", word);
  body.append("file", new Blob([wav], { type: "audio/wav" }), "recording.wav");

  let status: number | null = null;
  try {
    const response = await fetch(ELEVENLABS_URL, {
      method: "POST",
      headers: { "xi-api-key": key },
      body,
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    });
    status = response.status;
    if (response.ok) return transcriptSchema.parse(await response.json()).text;
  } catch {
    throw new EngineFailed("elevenlabs", status);
  }
  throw new EngineFailed("elevenlabs", status);
}

/** What `engine` heard in the recording, or null when it heard no word. The other engine is never asked. */
export async function dictate(engine: Engine, wav: Uint8Array<ArrayBuffer>): Promise<string | null> {
  const text = await (engine === "microsoft" ? microsoftText(wav) : elevenLabsText(wav));
  return /[\p{L}\p{N}]/u.test(text) ? text.trim() : null;
}
