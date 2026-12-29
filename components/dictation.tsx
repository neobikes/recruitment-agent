"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { flushSync } from "react-dom";
import type { ChatTexts, DictatedText, DictationFault, Engine, Language } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { SAMPLE_RATE, toWav } from "../lib/wav.ts";
import { errorAction, errorText, NO_ANSWER, readError, type RequestError } from "./error-text.ts";
import { Icon } from "./icons.tsx";
import { PressButton } from "./press-button.tsx";

// A question said instead of typed. The page records it, one of two engines turns it into text, and the text lands in
// the field for the visitor to check and send. The recording stays in the page's memory, for the other engine to try.

const MAX_MS = 120_000;
/** When the visitor is told that the end is near. */
const WARNING_MS = 110_000;
/** The route refuses a shorter one. */
const MIN_SECONDS = 0.5;

const ENGINES: readonly Engine[] = ["microsoft", "elevenlabs"];
const ENGINE_NAMES: Record<Engine, string> = { microsoft: "Microsoft", elevenlabs: "ElevenLabs" };

type Wav = Uint8Array<ArrayBuffer>;
type Fault = { dictation: DictationFault } | { request: RequestError };

/** What stands under the field once a recording is over. */
type Settled =
  | { at: "landed"; engine: Engine; wav: Wav }
  /** `wav` is null when there is no recording to send again. */
  | { at: "failed"; engine: Engine; wav: Wav | null; fault: Fault };

type Phase =
  | { at: "idle" }
  /** The browser is asking for the microphone. */
  | { at: "asking" }
  | { at: "recording"; startedAt: number; analyser: AnalyserNode; stop: () => void }
  /** `back` is what a cancel returns to: null for a recording that has given no text yet. */
  | { at: "working"; engine: Engine; back: Settled | null }
  | Settled;

interface DictationState {
  phase: Phase;
  /** The choice of the strip, for this recording and the next ones. */
  engine: Engine;
}

/** A dictated text and where it stands in the field. */
interface Placed {
  start: number;
  text: string;
}

const NOTHING_SAID: DictationState = { phase: { at: "idle" }, engine: "microsoft" };

function otherEngine(engine: Engine): Engine {
  return engine === "microsoft" ? "elevenlabs" : "microsoft";
}

/** Puts `text` where `earlier` still stands unchanged, otherwise at the caret. */
function place(value: string, caret: number, text: string, earlier: Placed | null): { value: string; placed: Placed } {
  if (earlier !== null) {
    const start = value.startsWith(earlier.text, earlier.start) ? earlier.start : value.indexOf(earlier.text);
    if (start !== -1) {
      const rest = value.slice(start + earlier.text.length);
      return { value: value.slice(0, start) + text + rest, placed: { start, text } };
    }
  }
  const before = value.slice(0, caret);
  const after = value.slice(caret);
  const lead = /\S$/.test(before) ? " " : "";
  const tail = /^[\p{L}\p{N}]/u.test(after) ? " " : "";
  return { value: before + lead + text + tail + after, placed: { start: caret + lead.length, text } };
}

function microphoneFault(error: unknown): DictationFault {
  const isRefused = error instanceof DOMException && ["NotAllowedError", "SecurityError"].includes(error.name);
  return isRefused ? "microphone_blocked" : "no_microphone";
}

/** One channel, `SAMPLE_RATE` samples a second; rejects when the browser cannot read what it recorded. */
async function samplesOf(recording: Blob): Promise<Float32Array> {
  const decoder = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  const audio = await decoder.decodeAudioData(await recording.arrayBuffer());
  const [first, ...others] = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i));
  if (others.length === 0) return first;
  return first.map((sample, i) => others.reduce((sum, channel) => sum + channel[i], sample) / audio.numberOfChannels);
}

async function faultOf(response: Response): Promise<Fault> {
  const body = (await response
    .clone()
    .json()
    .catch(() => null)) as { code?: unknown } | null;
  if (typeof body?.code === "string" && Object.hasOwn(uiText.dictation_faults, body.code)) {
    return { dictation: body.code as DictationFault };
  }
  const error = await readError(response);
  return error.code === NO_ANSWER.code ? { dictation: "engine_failed" } : { request: error };
}

async function textOf(wav: Wav, engine: Engine, signal: AbortSignal): Promise<DictatedText | Fault> {
  try {
    const response = await fetch(`/api/dictate?engine=${engine}`, {
      method: "POST",
      headers: { "Content-Type": "audio/wav" },
      body: wav,
      signal,
    });
    return response.ok ? ((await response.json()) as DictatedText) : await faultOf(response);
  } catch {
    return { dictation: "engine_failed" };
  }
}

/** `land` puts a text into the field, in the place of `earlier` where it can, and says where it stands. */
function createDictation(land: (text: string, earlier: Placed | null) => Placed) {
  let state = NOTHING_SAID;
  /** Aborted when what is under way is no longer wanted. */
  let attempt = new AbortController();
  /** What the present recording has put into the field. */
  let placed: Placed | null = null;
  const listeners = new Set<() => void>();

  function change(changes: Partial<DictationState>) {
    state = { ...state, ...changes };
    for (const listener of listeners) listener();
  }
  const enter = (phase: Phase) => change({ phase });
  const fail = (engine: Engine, wav: Wav | null, fault: Fault) => enter({ at: "failed", engine, wav, fault });

  function begin(): AbortSignal {
    attempt.abort();
    attempt = new AbortController();
    return attempt.signal;
  }

  async function send(wav: Wav, engine: Engine, signal: AbortSignal) {
    const result = await textOf(wav, engine, signal);
    if (signal.aborted) return;
    if ("text" in result) {
      placed = land(result.text, placed);
      enter({ at: "landed", engine, wav });
    } else {
      // Neither is mended by sending the same recording again.
      const isUseless =
        "dictation" in result && ["not_a_recording", "recording_too_long"].includes(result.dictation);
      fail(engine, isUseless ? null : wav, result);
    }
  }

  async function finish(recording: Blob, seconds: number, signal: AbortSignal) {
    const { engine } = state;
    enter({ at: "working", engine, back: null });
    if (seconds < MIN_SECONDS) {
      fail(engine, null, { dictation: "nothing_heard" });
      return;
    }
    let samples: Float32Array;
    try {
      samples = await samplesOf(recording);
    } catch {
      if (!signal.aborted) fail(engine, null, { dictation: "not_a_recording" });
      return;
    }
    if (signal.aborted) return;
    if (samples.length < MIN_SECONDS * SAMPLE_RATE) fail(engine, null, { dictation: "nothing_heard" });
    else await send(toWav(samples), engine, signal);
  }

  function capture(stream: MediaStream, signal: AbortSignal) {
    const recorder = new MediaRecorder(stream);
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);

    const stop = () => {
      if (recorder.state !== "inactive") recorder.stop();
    };
    const chunks: Blob[] = [];
    recorder.ondataavailable = ({ data }) => chunks.push(data);
    recorder.start();
    const startedAt = performance.now();
    const limit = setTimeout(stop, MAX_MS);
    // Comes after `stop`, and also when the browser ends the recording by itself.
    recorder.onstop = () => {
      clearTimeout(limit);
      for (const track of stream.getTracks()) track.stop();
      void context.close();
      const seconds = (performance.now() - startedAt) / 1000;
      if (!signal.aborted) void finish(new Blob(chunks, { type: recorder.mimeType }), seconds, signal);
    };
    signal.addEventListener("abort", stop);
    enter({ at: "recording", startedAt, analyser, stop });
  }

  return {
    read: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    choose: (engine: Engine) => change({ engine }),
    async record() {
      if (state.phase.at === "asking") return;
      const signal = begin();
      placed = null;
      enter({ at: "asking" });
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (error) {
        if (!signal.aborted) fail(state.engine, null, { dictation: microphoneFault(error) });
        return;
      }
      try {
        if (!signal.aborted) {
          capture(stream, signal);
          return;
        }
      } catch {
        fail(state.engine, null, { dictation: "not_a_recording" });
      }
      for (const track of stream.getTracks()) track.stop();
    },
    /** Sends the same recording again. */
    resend(wav: Wav, engine: Engine) {
      const { phase } = state;
      const back = phase.at === "landed" || phase.at === "failed" ? phase : null;
      const signal = begin();
      enter({ at: "working", engine, back });
      void send(wav, engine, signal);
    },
    /** Ends what is under way, and no text of it lands; what stands under the field stays. */
    cancel() {
      const { phase } = state;
      if (phase.at === "landed" || phase.at === "failed") return;
      attempt.abort();
      enter((phase.at === "working" ? phase.back : null) ?? { at: "idle" });
    },
    /** Forgets the recording too. */
    clear() {
      attempt.abort();
      placed = null;
      enter({ at: "idle" });
    },
  };
}

/** The dictation into `field`, whose text `onInput` changes. `onRecord` runs before the microphone is asked for. */
export function useDictation(
  field: RefObject<HTMLTextAreaElement | null>,
  onInput: (input: string) => void,
  onRecord: () => void,
) {
  const [dictation] = useState(() =>
    createDictation((text, earlier) => {
      const element = field.current;
      if (element === null) throw new Error("a dictated text has no field to land in");
      const { value, placed } = place(element.value, element.selectionEnd, text, earlier);
      // At once, so that the caret is set in the new text.
      flushSync(() => onInput(value));
      const end = placed.start + placed.text.length;
      element.setSelectionRange(end, end);
      return placed;
    }),
  );
  const state = useSyncExternalStore(dictation.subscribe, dictation.read, () => NOTHING_SAID);
  const { at } = state.phase;
  /** Whether the field takes the focus once this is over, as the last press allowed. */
  const focusesField = useRef(false);

  // The pressed control goes away with its phase. A visitor who has moved the focus elsewhere keeps it there.
  useEffect(() => {
    if (at === "asking" || at === "recording" || at === "working") return;
    if (focusesField.current && document.activeElement === document.body) field.current?.focus();
    focusesField.current = false;
  }, [at, field]);

  useEffect(() => {
    window.addEventListener("pagehide", dictation.cancel);
    return () => {
      window.removeEventListener("pagehide", dictation.cancel);
      dictation.cancel();
    };
  }, [dictation]);

  const pressed = (focusField: boolean) => {
    focusesField.current = focusField;
  };
  return {
    ...state,
    /** Whether the strip stands in the place of the field. */
    isOpen: at === "recording" || at === "working",
    /** Whether the microphone is asked for or records. */
    usesMicrophone: at === "asking" || at === "recording",
    choose: dictation.choose,
    record(focusField: boolean) {
      pressed(focusField);
      onRecord();
      void dictation.record();
    },
    finish(focusField: boolean) {
      pressed(focusField);
      if (state.phase.at === "recording") state.phase.stop();
    },
    resend(wav: Wav, engine: Engine, focusField: boolean) {
      pressed(focusField);
      dictation.resend(wav, engine);
    },
    cancel(focusField: boolean) {
      pressed(focusField);
      dictation.cancel();
    },
    /** For a question that is sent. */
    clear: dictation.clear,
  };
}

export type Dictation = ReturnType<typeof useDictation>;

const never = () => () => {};
const canRecord = () => "mediaDevices" in navigator && "MediaRecorder" in window && "OfflineAudioContext" in window;

/** The microphone, only where the browser can record. */
export function DictateButton({ dictation, language }: { dictation: Dictation; language: Language }) {
  const isOffered = useSyncExternalStore(never, canRecord, () => false);
  return isOffered ? (
    <PressButton
      className="icon-button dictate"
      aria-label={uiText.dictate[language]}
      data-tip={uiText.dictate[language]}
      onPress={dictation.record}
    >
      <Icon name="microphone" />
    </PressButton>
  ) : null;
}

const LEVEL_SIGNS = "▁▂▃▄▅▆▇█";
const LEVELS_SHOWN = 6;
const TICK_MS = 150;
/** Between a silent room and a voice close to the microphone. */
const QUIET_DB = -55;
const LOUD_DB = -15;

function levelSign(analyser: AnalyserNode): string {
  const samples = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(samples);
  const power = samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length;
  const share = (10 * Math.log10(power) - QUIET_DB) / (LOUD_DB - QUIET_DB);
  return LEVEL_SIGNS[Math.round(Math.max(0, Math.min(1, share)) * (LEVEL_SIGNS.length - 1))];
}

/** How long the recording lasts and how loud it is. */
function Meter({ startedAt, analyser, language }: { startedAt: number; analyser: AnalyserNode; language: Language }) {
  const [{ ms, levels }, setShown] = useState({ ms: 0, levels: LEVEL_SIGNS[0].repeat(LEVELS_SHOWN) });
  useEffect(() => {
    const ticking = setInterval(() => {
      const sign = levelSign(analyser);
      setShown((shown) => ({ ms: performance.now() - startedAt, levels: shown.levels.slice(1) + sign }));
    }, TICK_MS);
    return () => clearInterval(ticking);
  }, [startedAt, analyser]);
  const seconds = Math.floor(ms / 1000);
  return (
    <div className="meter">
      <div className="meter-line">
        <span aria-hidden="true">● </span>
        <span role="timer">
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        </span>
        <span className="levels" aria-hidden="true">
          {levels}
        </span>
      </div>
      {ms < WARNING_MS ? null : <p role="status">{uiText.ten_seconds_left[language]}</p>}
    </div>
  );
}

/** Stands in the place of the field while a recording is made and while an engine works on it. */
export function DictationStrip({
  dictation,
  language,
}: {
  dictation: Dictation;
  language: Language;
}) {
  const { phase, engine, cancel } = dictation;
  const strip = useRef<HTMLDivElement>(null);
  const done = useRef<HTMLButtonElement>(null);
  const engineName = useId();
  const engineLabelId = useId();
  const noticeId = useId();
  const isRecording = phase.at === "recording";

  // „Gotowe” takes the focus as it comes; once it is gone, the strip itself does, for a key still held down would press
  // „Anuluj”. A visitor who has moved the focus elsewhere keeps it there; the microphone is hidden with the field by now.
  useEffect(() => {
    const focused = document.activeElement;
    if (focused !== null && focused !== document.body && focused.closest("[hidden]") === null) return;
    (isRecording ? done : strip).current?.focus();
  }, [isRecording]);

  useEffect(() => {
    function keyDown(event: KeyboardEvent) {
      // Escape closes an open dialog first.
      if (event.key !== "Escape" || document.querySelector("dialog:modal") !== null) return;
      cancel(true);
    }
    document.addEventListener("keydown", keyDown);
    return () => document.removeEventListener("keydown", keyDown);
  }, [cancel]);

  const working = phase.at === "working" ? phase.engine : engine;
  return (
    <div ref={strip} className="dictation" role="group" tabIndex={-1} aria-label={uiText.dictate[language]}>
      <div className="dictation-row">
        <PressButton className="outlined" onPress={cancel}>
          {uiText.cancel[language]}
        </PressButton>
        {phase.at === "recording" ? (
          <>
            <Meter startedAt={phase.startedAt} analyser={phase.analyser} language={language} />
            <PressButton ref={done} className="filled" aria-describedby={noticeId} onPress={dictation.finish}>
              {uiText.done[language]}
            </PressButton>
          </>
        ) : (
          <p role="status">{uiText.transcribing[language]}</p>
        )}
      </div>
      {isRecording ? (
        <div className="engines" role="radiogroup" aria-labelledby={engineLabelId}>
          <span id={engineLabelId}>{uiText.engine[language]}:</span>
          {ENGINES.map((each) => (
            <label key={each}>
              <input
                type="radio"
                name={engineName}
                checked={each === engine}
                onChange={() => dictation.choose(each)}
              />
              {ENGINE_NAMES[each]}
            </label>
          ))}
        </div>
      ) : null}
      <p id={noticeId}>{uiText.engine_notices[working][language]}</p>
    </div>
  );
}

/** A button that sends the recording to `engine`, after the sentence that says where the voice goes. */
function SendAgain({
  engine,
  label,
  onPress,
  language,
}: {
  engine: Engine;
  label: string;
  onPress: (focusField: boolean) => void;
  language: Language;
}) {
  const noticeId = useId();
  return (
    <div className="send-again">
      <p id={noticeId}>{uiText.engine_notices[engine][language]}</p>
      <PressButton className="outlined" aria-describedby={noticeId} onPress={onPress}>
        {label}
      </PressButton>
    </div>
  );
}

function faultText(fault: Fault, engine: Engine, texts: ChatTexts, language: Language): string {
  if ("request" in fault) return errorText(fault.request, texts, language);
  return uiText.dictation_faults[fault.dictation][language].replace("{engine}", ENGINE_NAMES[engine]);
}

/** Under the field: what to do now, or what went wrong, and the ways to try again. */
export function DictationNote({
  dictation,
  texts,
  email,
  language,
}: {
  dictation: Dictation;
  texts: ChatTexts;
  email: string;
  language: Language;
}) {
  const { phase } = dictation;
  if (phase.at === "asking") {
    return (
      <div className="dictation-note">
        <p role="status">{uiText.allow_microphone[language]}</p>
      </div>
    );
  }
  if (phase.at !== "landed" && phase.at !== "failed") return null;
  // A paused assistant or an ended access takes no recording, whichever engine it is for.
  if (phase.at === "failed" && "request" in phase.fault && errorAction(phase.fault.request.code) === "write_to") {
    return (
      <div className="dictation-note">
        <p role="alert">{errorText(phase.fault.request, texts, language)}</p>
        <a className="outlined" href={`mailto:${email}`}>
          {texts.write_to[language]}
        </a>
      </div>
    );
  }

  const { engine, wav } = phase;
  const other = otherEngine(engine);
  const isRefused =
    phase.at === "failed" &&
    "dictation" in phase.fault &&
    ["microphone_blocked", "no_microphone"].includes(phase.fault.dictation);
  return (
    <div className="dictation-note">
      {phase.at === "landed" ? (
        <p role="status">{uiText.check_text[language]}</p>
      ) : (
        <p role="alert">{faultText(phase.fault, engine, texts, language)}</p>
      )}
      {wav === null ? (
        isRefused ? null : (
          <PressButton className="outlined" onPress={dictation.record}>
            {uiText.retry[language]}
          </PressButton>
        )
      ) : (
        <>
          {phase.at === "failed" ? (
            <SendAgain
              engine={engine}
              label={uiText.retry[language]}
              onPress={(focusField) => dictation.resend(wav, engine, focusField)}
              language={language}
            />
          ) : null}
          <SendAgain
            engine={other}
            label={uiText.other_engine[language].replace("{engine}", ENGINE_NAMES[other])}
            onPress={(focusField) => dictation.resend(wav, other, focusField)}
            language={language}
          />
        </>
      )}
    </div>
  );
}
