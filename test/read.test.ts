import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { POST } from "../app/api/read/route.ts";
import { SESSION_COOKIE } from "../lib/auth.ts";
import { newConversationId } from "../lib/conversation.ts";
import { store } from "../lib/store.ts";
import { askedStyle, PLAIN } from "../lib/style.ts";
import type { Answer, Language, ReadRequest, VoiceLine } from "../lib/types.ts";
import { tokenOf } from "./anthropic.ts";

const ORIGIN = "https://assistant.example.com";
const KEY = "a-made-up-elevenlabs-key";
process.env.AGENT_ELEVENLABS_API_KEY = KEY;

const SOUND = Buffer.from([1, 0, 2, 0]).toString("base64");
const PLAIN_SAID = "Uczy pływania od maja 2023 roku. Zna Redis.";
const CONCISE_SAID = "Uczy pływania.";
const ENGLISH_SAID = "She teaches swimming.";

interface Call {
  url: string;
  headers: Headers;
  body: { text: string; model_id: string; language_code: string };
  signal: AbortSignal;
}

/** From now on ElevenLabs answers with what `reply` gives. Returns the calls it gets. */
function elevenLabsGives(reply: (call: Call) => Response): Call[] {
  const calls: Call[] = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (!url.startsWith("https://api.elevenlabs.io/v1/text-to-speech/") || !init?.signal) {
      throw new Error("the stand-in answers only for ElevenLabs");
    }
    const call = { url, headers: new Headers(init.headers), body: JSON.parse(String(init.body)), signal: init.signal };
    calls.push(call);
    return reply(call);
  };
  return calls;
}

/** What ElevenLabs sends for a text: a character every tenth of a second, `size` of them in a line. */
function spokenLines(text: string, size = 20): string[] {
  const times = [...text].map((_, at) => at / 10);
  return Array.from({ length: Math.ceil(times.length / size) }, (_, line) => {
    const alignment = { character_start_times_seconds: times.slice(line * size, (line + 1) * size) };
    return `${JSON.stringify({ audio_base64: SOUND, alignment, quality_check: "words of ElevenLabs" })}\n`;
  });
}

function answerOf(point: string, language: Language = "pl"): Answer {
  return {
    status: "answered",
    language,
    points: [point],
    estimates: [],
    missing: [],
    opening: [],
    notices: [],
    question_back: null,
    order: null,
    next: null,
    sources: [],
    grounds: { points: [[]], estimates: [] },
    links: [],
    process: null,
    text: point,
  };
}

/** A conversation of `recipient`: an answer in two styles, whose place it returns, one in English and one with no words. */
async function stored(recipient: string): Promise<ReadRequest> {
  const id = newConversationId();
  const turn = {
    at: new Date().toISOString(),
    mode: "chat" as const,
    question: "Czego uczy?",
    style: PLAIN,
    mind: null,
    answer: answerOf("Uczy pływania od 05.2023. Zna Redis."),
    restyled: [{ style: askedStyle(true), answer: answerOf(CONCISE_SAID), costMicroUsd: 0, seconds: null }],
    costMicroUsd: 0,
    seconds: null,
    refusals: [],
  };
  const turns = [
    turn,
    { ...turn, answer: answerOf(ENGLISH_SAID, "en"), restyled: [] },
    { ...turn, answer: answerOf(""), restyled: [] },
  ];
  await store().createConversation(
    { id, recipient, channel: "web", createdAt: turn.at, turns, costMicroUsd: 0 },
    Date.now(),
  );
  return { conversation_id: id, turn: 0, ...PLAIN };
}

const as = (recipient: string) => ({ cookie: `${SESSION_COOKIE}=${tokenOf(recipient)}`, origin: ORIGIN });

function read(body: unknown, headers: Record<string, string> = as("people"), signal?: AbortSignal): Promise<Response> {
  return POST(
    new Request(`${ORIGIN}/api/read`, {
      method: "POST",
      headers: { host: new URL(ORIGIN).host, ...headers },
      body: JSON.stringify(body),
      signal,
    }),
  );
}

async function assertRefused(response: Response, status: number, code: string): Promise<string> {
  const text = await response.text();
  assert.deepEqual([response.status, (JSON.parse(text) as { code: string }).code], [status, code]);
  return text;
}

const linesIn = (text: string) => text.trimEnd().split("\n").map((line) => JSON.parse(line) as VoiceLine);

test("each version of an answer is read from what is stored, with the times its sentences begin", async () => {
  const place = await stored("people");
  const calls = elevenLabsGives(({ body }) => new Response(spokenLines(body.text).join("")));

  const response = await read(place);
  assert.equal(response.status, 200);
  assert.deepEqual(linesIn(await response.text()), [
    { sound: SOUND, begins: [0] },
    { sound: SOUND, begins: [PLAIN_SAID.indexOf("Zna") / 10] },
    { sound: SOUND, begins: [] },
    { whole: true },
  ]);
  await (await read({ ...place, concise: true })).text();
  await (await read({ ...place, turn: 1 })).text();

  assert.deepEqual(
    calls.map(({ body }) => [body.text, body.language_code]),
    [
      [PLAIN_SAID, "pl"],
      [CONCISE_SAID, "pl"],
      [ENGLISH_SAID, "en"],
    ],
  );
  const [{ url, headers, body }] = calls;
  assert.match(url, /\/stream\/with-timestamps\?output_format=pcm_24000$/);
  assert.equal(headers.get("xi-api-key"), KEY);
  assert.equal(body.model_id, "eleven_v4");
});

test("what may not be read is refused by name, and nothing is sent", async () => {
  const calls = elevenLabsGives(({ body }) => new Response(spokenLines(body.text).join("")));
  const place = await stored("people");

  await assertRefused(await read(place, {}), 401, "missing_credential");
  await assertRefused(await read(place, { authorization: `Bearer ${tokenOf("people")}` }), 401, "missing_credential");
  await assertRefused(await read(place, { ...as("people"), origin: "https://elsewhere.example.com" }), 403, "origin_not_allowed");
  await store().setRevoked("gone", true);
  await assertRefused(await read(place, as("gone")), 403, "revoked_credential");

  await assertRefused(await read(place, as("others")), 404, "conversation_not_found");
  await assertRefused(await read({ ...place, conversation_id: "c_made-up" }), 404, "conversation_not_found");
  // An answer with no words, and one that is not there.
  await assertRefused(await read({ ...place, turn: 2 }), 400, "invalid_request");
  await assertRefused(await read({ ...place, turn: 3 }), 400, "invalid_request");
  await assertRefused(await read({ ...place, friendly: true }), 400, "invalid_request");
  for (const body of [null, {}, { text: "Przeczytaj to." }, { ...place, text: "Przeczytaj to." }, { ...place, turn: -1 }]) {
    await assertRefused(await read(body), 400, "invalid_request");
  }

  const hurried = await stored("in-a-hurry");
  for (let i = 0; i < 30; i++) await store().gate("in-a-hurry", Date.now());
  await assertRefused(await read(hurried, as("in-a-hurry")), 429, "rate_limited");
  await store().setPaused(true);
  await assertRefused(await read(place), 503, "agent_paused");
  await store().setPaused(false);

  assert.deepEqual(calls, []);
});

test("a fault of ElevenLabs is told apart by its status alone, and none of its words leaves", async () => {
  const log = mock.method(console, "error", () => {});
  const place = await stored("people");
  const words = `refused: ${KEY}`;
  const brokenOff = () => {
    const [first] = spokenLines(PLAIN_SAID);
    return new Response(
      new ReadableStream({
        pull(controller) {
          if (this.sent) controller.error(new TypeError(words));
          else controller.enqueue(new TextEncoder().encode(first));
          this.sent = true;
        },
        sent: false,
      } as UnderlyingDefaultSource<Uint8Array> & { sent: boolean }),
    );
  };
  const refusedWith = (status: number) => () => Response.json({ detail: { message: words } }, { status });
  const unreachable = () => {
    throw new TypeError(words);
  };
  for (const [reply, status, code, logged] of [
    [refusedWith(401), 503, "voice_refused", "401"],
    [refusedWith(402), 503, "voice_refused", "402"],
    [refusedWith(403), 503, "voice_refused", "403"],
    [refusedWith(429), 502, "voice_failed", "429"],
    [refusedWith(500), 502, "voice_failed", "500"],
    [unreachable, 502, "voice_failed", "none"],
  ] as const) {
    elevenLabsGives(reply);
    log.mock.resetCalls();
    const text = await assertRefused(await read(place), status, code);
    const lines = log.mock.calls.map((call) => call.arguments.join(" "));
    assert.deepEqual(lines, [`a reading failed: elevenlabs, status ${logged}`]);
    assert.equal(text.includes(KEY), false);
  }

  // Broken off, ended before its text, and an error after all of it: the lines that came, and never the last one.
  const [first, ...later] = spokenLines(PLAIN_SAID);
  const errorInside = () => new Response([first, ...later, `${JSON.stringify({ detail: words })}\n`].join(""));
  for (const [reply, begins] of [
    [brokenOff, [[0]]],
    [() => new Response(first), [[0]]],
    [errorInside, [[0], [PLAIN_SAID.indexOf("Zna") / 10], []]],
  ] as const) {
    elevenLabsGives(reply);
    log.mock.resetCalls();
    const lines = linesIn(await (await read(place)).text());
    assert.deepEqual(lines, begins.map((each) => ({ sound: SOUND, begins: each })));
    assert.deepEqual(log.mock.calls.map((call) => call.arguments), [["a reading broke off: elevenlabs"]]);
  }
  log.mock.restore();
});

test("a visitor who leaves ends the work of ElevenLabs", async () => {
  const place = await stored("people");
  const endless = ({ signal }: Call) =>
    new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(spokenLines(PLAIN_SAID)[0]));
          signal.addEventListener("abort", () => controller.error(signal.reason));
        },
      }),
    );
  const calls = elevenLabsGives(endless);
  const reader = (await read(place)).body?.getReader();
  await reader?.read();
  assert.equal(calls[0].signal.aborted, false);
  await reader?.cancel();
  assert.equal(calls[0].signal.aborted, true);

  const leaving = new AbortController();
  await read(place, as("people"), leaving.signal);
  assert.equal(calls[1].signal.aborted, false);
  leaving.abort();
  assert.equal(calls[1].signal.aborted, true);
});
