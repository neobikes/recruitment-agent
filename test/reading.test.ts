import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { createReading, type ReadText } from "../components/reading.ts";
import { PLAIN } from "../lib/style.ts";
import type { VoiceLine } from "../lib/types.ts";
import { VOICE_SAMPLE_RATE } from "../lib/voice-lines.ts";

// The one reading of the page, run with stand-ins for the browser: a clock that a test moves, a player that keeps time by it,
// a list of what the browser's voice was asked to say, and a server whose lines come when the test sends them.

const STEP_MS = 50;
mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });

interface Player {
  now: number;
  state: AudioContextState;
  sources: { from: number; until: number; source: Source }[];
}
interface Source {
  buffer: { duration: number } | null;
  onended: (() => void) | null;
}

let player: Player | null = null;

class StandInContext extends EventTarget {
  readonly player: Player = { now: 0, state: "suspended", sources: [] };
  readonly destination = {};
  constructor() {
    super();
    player = this.player;
  }
  get currentTime() {
    return this.player.now;
  }
  get state() {
    return this.player.state;
  }
  private async turn(state: AudioContextState) {
    await Promise.resolve();
    if (this.player.state === state) return;
    this.player.state = state;
    this.dispatchEvent(new Event("statechange"));
  }
  resume() {
    return this.turn("running");
  }
  suspend() {
    return this.turn("suspended");
  }
  createBuffer(_: number, length: number, rate: number) {
    if (length === 0) throw new Error("NotSupportedError");
    return { duration: length / rate, copyToChannel: () => undefined };
  }
  createBufferSource() {
    const { player } = this;
    const source = {
      buffer: null as Source["buffer"],
      onended: null as Source["onended"],
      connect: () => undefined,
      disconnect: () => undefined,
      start(at = 0) {
        const from = Math.max(at, player.now);
        player.sources.push({ from, until: from + (source.buffer?.duration ?? 0), source });
      },
      stop(at = 0) {
        for (const each of player.sources) {
          if (each.source === source) each.until = Math.min(each.until, Math.max(at, player.now));
        }
      },
    };
    return source;
  }
}

class StandInUtterance {
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readonly text: string;
  constructor(text: string) {
    this.text = text;
  }
}

/** The browser's voice: what it was asked to say, and nothing begins or ends before the test says so. */
const said: StandInUtterance[] = [];
const speech = Object.assign(new EventTarget(), {
  speaking: true,
  pending: false,
  getVoices: () => [{ name: "Google polski", lang: "pl-PL" }],
  speak: (utterance: StandInUtterance) => said.push(utterance),
  cancel: () => said.splice(0),
});

Object.assign(globalThis, {
  AudioContext: StandInContext,
  SpeechSynthesisUtterance: StandInUtterance,
  speechSynthesis: speech,
});

/** Lets the promises that wait run on. */
async function settle() {
  for (let turn = 0; turn < 30; turn += 1) await new Promise((done) => setImmediate(done));
}

/** Moves the clock, and the player with it while it runs. */
async function pass(ms: number) {
  for (let left = ms; left > 0; left -= STEP_MS) {
    mock.timers.tick(STEP_MS);
    if (player?.state === "running") {
      player.now += STEP_MS / 1000;
      const { now, sources } = player;
      const ended = sources.filter(({ until }) => until <= now);
      player.sources = sources.filter(({ until }) => until > now);
      for (const { source } of ended) source.onended?.();
    }
    await settle();
  }
}

/** From now on `/api/read` answers so; a line is sent, and the body ended, by the test. */
function serverGives(status = 200, code?: string) {
  let controller: ReadableStreamDefaultController<Uint8Array>;
  const asked: string[] = [];
  const body = new ReadableStream<Uint8Array>({
    start(each) {
      controller = each;
    },
  });
  globalThis.fetch = async (input) => {
    asked.push(String(input));
    return status === 200 ? new Response(body) : Response.json({ code, message: "" }, { status });
  };
  return {
    asked,
    async send(line: VoiceLine) {
      controller.enqueue(new TextEncoder().encode(`${JSON.stringify(line)}\n`));
      await settle();
    },
    async end() {
      controller.close();
      await settle();
    },
  };
}

const soundOf = (seconds: number) => Buffer.alloc(seconds * VOICE_SAMPLE_RATE * 2).toString("base64");

function textOf(id: string, ...sentences: string[]): ReadText {
  return {
    id,
    language: "pl",
    place: { conversation_id: "c_made-up", turn: 0, ...PLAIN },
    sentences: sentences.map((sentence, index) => ({
      said: sentence,
      places: [{ part: `points-${index}`, start: 0, end: sentence.length }],
    })),
  };
}

/** The state in a word, the paragraph that is marked, and whether the page says that the voice is getting ready. */
function shown(reading: ReturnType<typeof createReading>) {
  const state = reading.read();
  return state.at === "reading" || state.at === "paused"
    ? [state.at, state.places?.[0].part ?? null, state.isLate]
    : [state.at];
}

const TEXT = textOf("first", "Raz.", "Dwa.", "Trzy.");

test("ElevenLabs' voice is waited for in words after a second, moves the mark with it, and is silent at a pause and at its end", async () => {
  said.length = 0;
  const reading = createReading();
  const server = serverGives();
  reading.press(TEXT);
  assert.deepEqual(shown(reading), ["reading", null, false]);
  await pass(900);
  assert.deepEqual(shown(reading), ["reading", null, false]);
  await pass(300);
  assert.deepEqual(shown(reading), ["reading", null, true]);

  await server.send({ sound: soundOf(2), begins: [0, 1] });
  await pass(500);
  assert.deepEqual(shown(reading), ["reading", "points-0", false]);
  await pass(1000);
  assert.deepEqual(shown(reading), ["reading", "points-1", false]);

  reading.press(TEXT);
  assert.deepEqual(shown(reading), ["paused", "points-1", false]);
  await pass(10_000);
  assert.equal(player?.state, "suspended");
  // What comes meanwhile waits, and no silence of a pause is taken for a fault.
  await server.send({ sound: soundOf(1), begins: [2] });
  await server.send({ whole: true });
  await server.end();
  assert.deepEqual(shown(reading), ["paused", "points-1", false]);
  reading.press(TEXT);
  await pass(1000);
  assert.deepEqual(shown(reading), ["reading", "points-2", false]);
  await pass(1200);
  assert.deepEqual(shown(reading), ["silent"]);
  assert.deepEqual(server.asked, ["/api/read"]);
  assert.equal(said.length, 0);
});

test("where ElevenLabs' voice breaks off, the browser's goes on from the sentence that was cut", async () => {
  said.length = 0;
  const reading = createReading();
  const server = serverGives();
  reading.press(TEXT);
  // The second sentence is whole, the third has only begun.
  await server.send({ sound: soundOf(2.5), begins: [0, 1, 2] });
  await server.end();
  await pass(1500);
  assert.deepEqual(shown(reading), ["reading", "points-1", false]);
  assert.equal(said.length, 0);
  await pass(1000);
  assert.deepEqual(said.map(({ text }) => text), ["Trzy."]);
  said[0].onstart?.();
  assert.deepEqual(shown(reading), ["reading", "points-2", false]);
  said[0].onend?.();
  assert.deepEqual(shown(reading), ["silent"]);
});

test("without a sound within 4 seconds, and at once after a refusal, the browser's voice reads all of it", async () => {
  said.length = 0;
  const reading = createReading();
  const slow = serverGives();
  reading.press(TEXT);
  await pass(3800);
  assert.equal(said.length, 0);
  await pass(400);
  assert.deepEqual(said.map(({ text }) => text), ["Raz.", "Dwa.", "Trzy."]);
  assert.deepEqual(shown(reading), ["reading", null, true]);
  said[0].onstart?.();
  assert.deepEqual(shown(reading), ["reading", "points-0", false]);
  // A sound that comes now is nobody's.
  await slow.send({ sound: soundOf(1), begins: [0] });
  await pass(500);
  assert.equal(player?.sources.length, 0);
  reading.stop();
  assert.deepEqual([shown(reading), said.length], [["silent"], 0]);

  const refusing = serverGives(503, "voice_refused");
  reading.press(TEXT);
  await settle();
  assert.equal(said.length, 3);
  reading.stop();
  reading.press(TEXT);
  assert.equal(said.length, 3);
  assert.deepEqual(refusing.asked, ["/api/read"]);
  reading.stop();
});
