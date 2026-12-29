import type { ReadRequest, VoiceErrorCode, VoiceLine } from "../lib/types.ts";
import { linesOf, placeAt, type QueuedPiece, sentenceAt, VOICE_SAMPLE_RATE } from "../lib/voice-lines.ts";
import type { Voice, VoiceEvents } from "./voice.ts";

// The voice of ElevenLabs. Its sound comes from the server in lines, and is played while the rest of it is still made.

const TICK_MS = 100;
/** The voice has broken off when nothing new of it has been heard for so long. */
const SILENCE_MS = 4000;
/** A piece begins this far ahead of the player's clock at the least: one asked for too late would lose its beginning. */
const LEAD_S = 0.05;
const REFUSED: VoiceErrorCode = "voice_refused";

/** Null where the browser has no player, or gives none. */
function newPlayer(): AudioContext | null {
  try {
    return new AudioContext({ sampleRate: VOICE_SAMPLE_RATE });
  } catch {
    return null;
  }
}

/** An iPhone plays what comes later only when a sound has been started inside the press. */
function startSilence(player: AudioContext) {
  const source = player.createBufferSource();
  source.buffer = player.createBuffer(1, 1, VOICE_SAMPLE_RATE);
  source.connect(player.destination);
  source.start();
}

/** The sound of a line, as the player takes it. */
function samplesOf(sound: string): Float32Array<ArrayBuffer> {
  const bytes = Uint8Array.from(atob(sound), (byte) => byte.charCodeAt(0));
  if (bytes.length % 2 === 1) throw new Error("a sample of the sound is cut in two");
  const view = new DataView(bytes.buffer);
  return Float32Array.from({ length: bytes.length / 2 }, (_, i) => view.getInt16(2 * i, true) / 32_768);
}

/** The sound that has come, played piece after piece. A place is in seconds of the whole sound. */
function createQueue(player: AudioContext, onPieceEnd: () => void) {
  const pieces: (QueuedPiece & { source: AudioBufferSourceNode })[] = [];
  let seconds = 0;
  /** By the player's clock. */
  let endsAt = 0;
  return {
    add(samples: Float32Array<ArrayBuffer>) {
      const buffer = player.createBuffer(1, samples.length, VOICE_SAMPLE_RATE);
      buffer.copyToChannel(samples, 0);
      const source = player.createBufferSource();
      source.buffer = buffer;
      source.onended = onPieceEnd;
      source.connect(player.destination);
      const at = Math.max(endsAt, player.currentTime + LEAD_S);
      source.start(at);
      pieces.push({ source, at, from: seconds, seconds: buffer.duration });
      seconds += buffer.duration;
      endsAt = at + buffer.duration;
    },
    seconds: () => seconds,
    /** Null before the first piece is heard. */
    place: () => placeAt(pieces, player.currentTime),
    /** Nothing from `place` on will be heard. */
    cut(place: number) {
      for (const { source, at, from } of pieces) source.stop(at + Math.max(0, place - from));
    },
    clear() {
      for (const { source } of pieces) {
        // Of one stopped in a pause it would come only when the player runs again, in the next reading.
        source.onended = null;
        source.stop();
        source.disconnect();
      }
    },
  };
}

/** The lines of an answer read aloud: none where the server gives no voice. Throws where they break off. */
async function* voiceLinesOf(
  place: ReadRequest,
  signal: AbortSignal,
  onRefused: () => void,
): AsyncGenerator<VoiceLine> {
  const response = await fetch("/api/read", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(place),
    signal,
  });
  if (!response.ok || response.body === null) {
    const error = (await response.json().catch(() => null)) as { code?: unknown } | null;
    if (error?.code === REFUSED) onRefused();
    return;
  }
  for await (const line of linesOf(response.body)) yield JSON.parse(line) as VoiceLine;
}

function cloudVoice(
  player: AudioContext,
  place: ReadRequest,
  { onSentence, onEnd, onFail, onPause }: VoiceEvents,
  onRefused: () => void,
): Voice {
  /** Aborted once the voice has ended, the request with it. */
  const life = new AbortController();
  const sound = createQueue(player, endIfHeard);
  const begins: number[] = [];
  let hasBegun = false;
  /** From a press of ▶ to the next pause, null in a pause; `isRunning` once the player has done as it was asked. */
  let stretch: { isRunning: boolean; ticking: ReturnType<typeof setInterval> } | null = null;
  /** Where in the sound the voice ends, and what it tells then; null while more sound may come. */
  let ending: { place: number; tell: () => void } | null = null;
  /** The place that was heard last, since when, and its sentence. */
  let heard: number | null = null;
  let heardSince = 0;
  let sentence: number | null = null;

  function play() {
    heardSince = Date.now();
    const present = { isRunning: false, ticking: setInterval(tick, TICK_MS) };
    stretch = present;
    // Asked for even where the state says „running”: a pause may still be under way. A player that does not start is seen by
    // its silence.
    player.resume().then(
      () => {
        present.isRunning = true;
      },
      () => undefined,
    );
    if (hasBegun) return;
    hasBegun = true;
    startSilence(player);
    void receive();
  }

  function pause() {
    if (stretch === null) return;
    clearInterval(stretch.ticking);
    stretch = null;
    player.suspend().catch(() => undefined);
  }

  function end() {
    if (life.signal.aborted) return;
    life.abort();
    pause();
    sound.clear();
  }

  function endIfHeard() {
    if (ending === null || (sound.place() ?? 0) < ending.place) return;
    end();
    ending.tell();
  }

  function tick() {
    endIfHeard();
    if (life.signal.aborted) return;
    const now = sound.place();
    if (now !== null && now !== heard) {
      heard = now;
      heardSince = Date.now();
      const next = sentenceAt(begins, now);
      if (next === sentence) return;
      sentence = next;
      onSentence(next);
    } else if (Date.now() - heardSince >= SILENCE_MS) {
      end();
      onFail(sentenceAt(begins, now ?? 0), "failed");
    }
  }

  /** No more sound will come. What was said whole is still heard. */
  function breakOff() {
    const from = sentenceAt(begins, sound.seconds());
    // Before the first sentence there is nothing to hear.
    const last = from === 0 ? 0 : begins[from];
    ending = { place: last, tell: () => onFail(from, "failed") };
    sound.cut(last);
    endIfHeard();
  }

  function take(line: VoiceLine) {
    if ("whole" in line) {
      ending = { place: sound.seconds(), tell: onEnd };
      endIfHeard();
      return;
    }
    const samples = samplesOf(line.sound);
    if (samples.length > 0) sound.add(samples);
    begins.push(...line.begins);
  }

  async function receive() {
    const { signal } = life;
    try {
      for await (const line of voiceLinesOf(place, signal, onRefused)) {
        if (signal.aborted) return;
        take(line);
      }
    } catch {
      // No network, a stream that broke or a line that cannot be read: the same as lines that end too soon.
    }
    if (!signal.aborted && ending === null) breakOff();
  }

  const stateChanged = () => {
    if (stretch === null || !stretch.isRunning || player.state === "running") return;
    // The browser has paused it. Without a pause of ours it would also go on by itself, under a button that says ▶.
    pause();
    onPause();
  };
  player.addEventListener("statechange", stateChanged, { signal: life.signal });

  return { play, pause, end };
}

/** The voices of one page, which share its player. */
export function createCloudVoices() {
  let player: AudioContext | null = null;
  let isRefused = false;
  return {
    /** Has to run inside a press, as its `play`. Null where the browser cannot play it, and once ElevenLabs has refused. */
    voiceFor(place: ReadRequest, events: VoiceEvents): Voice | null {
      if (isRefused) return null;
      player ??= newPlayer();
      if (player === null) return null;
      return cloudVoice(player, place, events, () => {
        isRefused = true;
      });
    },
  };
}
