import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { POST } from "../app/api/dictate/route.ts";
import { candidate } from "../candidate/index.ts";
import { SESSION_COOKIE } from "../lib/auth.ts";
import { store } from "../lib/store.ts";
import type { Engine } from "../lib/types.ts";
import { SAMPLE_RATE, toWav, wavSeconds } from "../lib/wav.ts";
import { IN_AN_HOUR, tokenOf } from "./anthropic.ts";

const ORIGIN = "https://assistant.example.com";
const TEXT = "Czy zna Pythona?";
const ELEVENLABS_KEY = "a-made-up-elevenlabs-key";
const OIDC_TOKEN = ["{}", JSON.stringify({ exp: IN_AN_HOUR }), "a-made-up-signature"]
  .map((part) => Buffer.from(part).toString("base64url"))
  .join(".");
process.env.AGENT_ELEVENLABS_API_KEY = ELEVENLABS_KEY;
process.env.VERCEL_OIDC_TOKEN = OIDC_TOKEN;
delete process.env.AI_GATEWAY_API_KEY;
delete process.env.VERCEL_OIDC_TOKEN_FILE;

const ADDRESSES: Record<string, Engine> = {
  "https://ai-gateway.vercel.sh/v4/ai/transcription-model": "microsoft",
  "https://api.elevenlabs.io/v1/speech-to-text": "elevenlabs",
};

interface EngineCall {
  engine: Engine;
  headers: Headers;
  body: unknown;
}

/** From now on both engines answer with what `reply` gives. Returns the calls they get, in their order. */
function enginesGive(reply: () => Response): EngineCall[] {
  const calls: EngineCall[] = [];
  globalThis.fetch = async (input, init) => {
    const engine = ADDRESSES[input instanceof Request ? input.url : String(input)];
    if (engine === undefined) throw new Error("the stand-in answers only for the two engines");
    calls.push({ engine, headers: new Headers(init?.headers), body: init?.body });
    return reply();
  };
  return calls;
}

function recording(seconds: number): Uint8Array<ArrayBuffer> {
  return toWav(Float32Array.from({ length: seconds * SAMPLE_RATE }, (_, at) => Math.sin(at / 10)));
}

const as = (recipient: string) => ({ cookie: `${SESSION_COOKIE}=${tokenOf(recipient)}`, origin: ORIGIN });
const signedIn = as("people");

function dictate(query: string, body: Uint8Array<ArrayBuffer>, headers: Record<string, string> = signedIn) {
  return POST(
    new Request(`${ORIGIN}/api/dictate${query}`, {
      method: "POST",
      headers: { host: new URL(ORIGIN).host, ...headers },
      body,
    }),
  );
}

async function assertRefused(response: Response, status: number, code: string): Promise<string> {
  const body = (await response.json()) as { code: string; message: string };
  assert.deepEqual([response.status, body.code], [status, code]);
  return body.message;
}

test("Microsoft gets the recording with the words to listen for, and ElevenLabs is not called", async () => {
  const calls = enginesGive(() => Response.json({ text: ` ${TEXT} ` }));
  const wav = recording(1);
  const response = await dictate("?engine=microsoft", wav);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { text: TEXT });

  assert.deepEqual(calls.map(({ engine }) => engine), ["microsoft"]);
  const [{ headers, body }] = calls;
  assert.equal(headers.get("ai-model-id"), "microsoft/mai-transcribe-2.5");
  const sent = JSON.parse(String(body));
  assert.equal(sent.audio, Buffer.from(wav).toString("base64"));
  assert.equal(sent.mediaType, "audio/wav");
  assert.equal(sent.providerOptions.gateway.zeroDataRetention, true);
  const { phrases } = sent.providerOptions.azure.phraseList;
  for (const word of ["Python", ...candidate.profile.spokenNames]) assert.ok(phrases.includes(word), word);
});

test("ElevenLabs gets the recording with the words to listen for, and Microsoft is not called", async () => {
  const calls = enginesGive(() => Response.json({ language_code: "pol", text: TEXT }));
  const wav = recording(1);
  const response = await dictate("?engine=elevenlabs", wav);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { text: TEXT });

  assert.deepEqual(calls.map(({ engine }) => engine), ["elevenlabs"]);
  const [{ headers, body }] = calls;
  assert.equal(headers.get("xi-api-key"), ELEVENLABS_KEY);
  assert.ok(body instanceof FormData);
  const file = body.get("file");
  assert.ok(file instanceof File);
  assert.deepEqual(new Uint8Array(await file.arrayBuffer()), wav);
  assert.equal(body.get("model_id"), "scribe_v3");
  assert.equal(body.get("tag_audio_events"), "false");
  assert.equal(body.get("timestamps_granularity"), "none");
  const words = body.getAll("keyterms");
  for (const word of ["Python", ...candidate.profile.spokenNames]) assert.ok(words.includes(word), word);
});

test("what may not go to an engine is refused by name, and no engine is called", async () => {
  const calls = enginesGive(() => Response.json({ text: TEXT }));
  const toMicrosoft = "?engine=microsoft";

  await assertRefused(await dictate(toMicrosoft, recording(1), {}), 401, "missing_credential");
  await assertRefused(
    await dictate(toMicrosoft, recording(1), { authorization: `Bearer ${tokenOf("people")}` }),
    401,
    "missing_credential",
  );
  for (const query of ["", "?engine=", "?engine=whisper"]) {
    await assertRefused(await dictate(query, recording(1)), 400, "invalid_request");
  }

  const tooLong = "The recording is longer than 2 minutes.";
  assert.equal(await assertRefused(await dictate(toMicrosoft, recording(121.5)), 413, "recording_too_long"), tooLong);
  // Twice as many samples a second, so 63 seconds: it is the bytes that are too many.
  const heavy = recording(126);
  new DataView(heavy.buffer).setUint32(24, 2 * SAMPLE_RATE, true);
  new DataView(heavy.buffer).setUint32(28, 4 * SAMPLE_RATE, true);
  assert.equal(wavSeconds(heavy), 63);
  assert.equal(await assertRefused(await dictate(toMicrosoft, heavy), 413, "recording_too_long"), tooLong);

  for (const body of [new Uint8Array(), new TextEncoder().encode("this is no recording"), recording(1).slice(0, 20_000)]) {
    await assertRefused(await dictate(toMicrosoft, body), 415, "not_a_recording");
  }
  await assertRefused(await dictate(toMicrosoft, recording(0.4)), 422, "nothing_heard");

  // What is no recording takes its place in the minute too.
  const hurried = as("in-a-hurry");
  for (let i = 0; i < 30; i++) await assertRefused(await dictate(toMicrosoft, new Uint8Array(), hurried), 415, "not_a_recording");
  await assertRefused(await dictate(toMicrosoft, recording(1), hurried), 429, "rate_limited");

  await store().setPaused(true);
  await assertRefused(await dictate(toMicrosoft, recording(1)), 503, "agent_paused");
  await store().setPaused(false);

  assert.deepEqual(calls, []);
});

test("a recording in which an engine hears no word is refused", async () => {
  for (const text of ["", " \n", "..."]) {
    enginesGive(() => Response.json({ text }));
    for (const engine of ["microsoft", "elevenlabs"]) {
      await assertRefused(await dictate(`?engine=${engine}`, recording(1)), 422, "nothing_heard");
    }
  }
});

test("an engine's fault names the engine and the status alone, never a key", async () => {
  const log = mock.method(console, "error", () => {});
  const repeated = `refused: ${ELEVENLABS_KEY} ${OIDC_TOKEN}`;
  const faults: [() => Response, string][] = [
    [() => Response.json({ detail: repeated, error: { message: repeated, type: "rate_limit_exceeded" } }, { status: 429 }), "429"],
    [
      () => {
        throw new TypeError(repeated);
      },
      "",
    ],
    [() => Response.json({ detail: repeated }), ""],
  ];
  for (const engine of ["microsoft", "elevenlabs"]) {
    for (const [reply, status] of faults) {
      const calls = enginesGive(reply);
      log.mock.resetCalls();
      const message = await assertRefused(await dictate(`?engine=${engine}`, recording(1)), 502, "engine_failed");
      assert.equal(calls.length, 1, "an engine is asked once");
      const [logged, ...more] = log.mock.calls.map((call) => call.arguments.join(" "));
      assert.deepEqual(more, []);
      assert.match(logged, new RegExp(`${engine}.*${status}`));
      for (const secret of [ELEVENLABS_KEY, OIDC_TOKEN]) {
        assert.equal(`${message} ${logged}`.includes(secret), false);
      }
    }
  }
  log.mock.restore();
});

test("toWav writes a header of 44 bytes that wavSeconds reads, and keeps the samples", () => {
  const wav = toWav(Float32Array.from([0, 1, -1, 2, -2]));
  assert.equal(wav.length, 44 + 10);
  assert.equal(wavSeconds(wav), 5 / SAMPLE_RATE);
  const view = new DataView(wav.buffer);
  assert.equal(view.getUint32(4, true), wav.length - 8);
  assert.deepEqual([0, 1, 2, 3, 4].map((at) => view.getInt16(44 + 2 * at, true)), [0, 32767, -32768, 32767, -32768]);
  assert.equal(wavSeconds(recording(2.5)), 2.5);
});
