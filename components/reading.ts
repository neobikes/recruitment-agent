import { chooseVoice, type Place, type Sentence } from "../lib/speech.ts";
import type { Language, ReadRequest } from "../lib/types.ts";
import { allowBrowserVoice, browserVoice, synthesis } from "./browser-voice.ts";
import { createCloudVoices } from "./cloud-voice.ts";
import type { Voice, VoiceEvents } from "./voice.ts";

// The one reading of the page. ElevenLabs' voice begins it, and where that one cannot, the browser's goes on with it.

declare global {
  interface Navigator {
    /** Safari has it; other browsers may not. */
    audioSession?: { type: "auto" | "playback" };
  }
}

/** Without a sound by then, the page says that the voice is getting ready. */
const LATE_MS = 1000;

export type ReadingState =
  | { at: "silent" }
  /**
   * `places` is what is heard now, or stood at the pause; null before the first sound. `isLate`: a second has gone by since
   * the press without a sound.
   */
  | { at: "reading" | "paused"; id: string; language: Language; places: readonly Place[] | null; isLate: boolean }
  | { at: "no_voice" | "failed"; id: string; language: Language };

/** An answer to read: `id` is its button's, `place` where the server finds it. */
export interface ReadText {
  id: string;
  place: ReadRequest;
  language: Language;
  sentences: readonly Sentence[];
}

const SILENT: ReadingState = { at: "silent" };

export function createReading() {
  const cloudVoices = createCloudVoices();
  const listeners = new Set<() => void>();
  let state: ReadingState = SILENT;
  /** The voice of the reading, also in a pause; null when there is no reading. */
  let present: Voice | null = null;
  let usesMicrophone = false;
  let waiting: ReturnType<typeof setTimeout> | undefined;

  function enter(next: ReadingState) {
    clearTimeout(waiting);
    state = next;
    if (next.at === "reading" && next.places === null && !next.isLate) {
      waiting = setTimeout(() => enter({ ...next, isLate: true }), LATE_MS);
    }
    setAudioSession();
    for (const listener of listeners) listener();
  }

  /** As „playback” an iPhone reads on with its sound switched off, and gives nobody the microphone. */
  function setAudioSession() {
    const { audioSession } = navigator;
    if (audioSession === undefined) return;
    audioSession.type = state.at === "reading" && !usesMicrophone ? "playback" : "auto";
  }

  function stop() {
    present?.end();
    present = null;
    if (state !== SILENT) enter(SILENT);
  }

  /** The voice that reads has paused. */
  function paused() {
    if (state.at === "reading") enter({ ...state, at: "paused", isLate: false });
  }

  /** Makes the voice that reads `text` from now on. What one before it still tells changes nothing. */
  function appoint<Made extends Voice | null>(
    { id, language, sentences }: ReadText,
    make: (events: VoiceEvents) => Made,
    onFail: VoiceEvents["onFail"],
  ): Made {
    const whilePresent =
      <Told extends unknown[]>(act: (...told: Told) => void) =>
      (...told: Told) => {
        if (voice === present) act(...told);
      };
    const voice: Made = make({
      onSentence: whilePresent((sentence) =>
        enter({ at: "reading", id, language, places: sentences[sentence].places, isLate: false }),
      ),
      onEnd: whilePresent(stop),
      onFail: whilePresent(onFail),
      onPause: whilePresent(paused),
    });
    present = voice;
    return voice;
  }

  function appointBrowserVoice(text: ReadText, from: number): Voice {
    const { id, language, sentences } = text;
    const said = sentences.map((sentence) => sentence.said);
    return appoint(
      text,
      (events) => browserVoice({ sentences: said, language, from }, events),
      (_, why) => {
        present = null;
        enter({ at: why, id, language });
      },
    );
  }

  function begin(text: ReadText) {
    present?.end();
    enter({ at: "reading", id: text.id, language: text.language, places: null, isLate: false });
    const cloudVoice = appoint(
      text,
      (events) => cloudVoices.voiceFor(text.place, events),
      (from) => {
        const next = appointBrowserVoice(text, from);
        // In a pause it waits for ▶.
        if (state.at === "reading") next.play();
      },
    );
    if (cloudVoice !== null) allowBrowserVoice();
    (cloudVoice ?? appointBrowserVoice(text, 0)).play();
  }

  return {
    read: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** The one button of a reading: ▶, ❚❚ and ▶ again. Has to run inside the press, or some browsers play nothing. */
    press(text: ReadText) {
      const own = state.at !== "silent" && state.id === text.id ? state : null;
      if (own?.at === "paused") {
        enter({ ...own, at: "reading" });
        present?.play();
      } else if (own?.at !== "reading") begin(text);
      else if (own.places === null) stop();
      else {
        present?.pause();
        paused();
      }
    },
    stop,
    /** The button of this reading goes away. */
    leave(id: string) {
      if (state.at !== "silent" && state.id === id) stop();
    },
    /** Takes away that this reading had no voice or failed. */
    dismiss(id: string) {
      if ((state.at === "no_voice" || state.at === "failed") && state.id === id) enter(SILENT);
    },
    /** A dictation asks for the microphone or records. */
    yieldMicrophone(isUsed: boolean) {
      usesMicrophone = isUsed;
      setAudioSession();
    },
    /** Asks the browser for its voices, which it may list only then; „no voice” goes away once there is one. */
    follow(): () => void {
      const speech = synthesis();
      if (speech === undefined) return () => {};
      const changed = () => {
        if (state.at === "no_voice" && chooseVoice(speech.getVoices(), state.language) !== null) enter(SILENT);
      };
      speech.getVoices();
      speech.addEventListener("voiceschanged", changed);
      return () => speech.removeEventListener("voiceschanged", changed);
    },
  };
}
