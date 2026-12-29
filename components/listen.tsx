"use client";

import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { chooseVoice, lacksVoice, type Utterance, utterancesOf } from "../lib/speech.ts";
import type { Answer, ChatTexts, Language, PerLanguage } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { IconButton } from "./icons.tsx";

// An answer read aloud by a voice of the browser, after a press alone and one in the page at a time.

/** The end of a reading is looked for this often: some voices never tell it. */
const POLL_MS = 1000;
/** A reading that has not begun by then has failed. */
const START_WITHIN_MS = 3000;
/** What the browser chooses a voice by when it lists none. */
const LANGUAGE_TAGS: PerLanguage<string> = { pl: "pl-PL", en: "en-US" };

type ReadingState =
  | { at: "silent" }
  /** `id` is the button's, `language` the answer's. */
  | { at: "reading" | "no_voice" | "failed"; id: string; language: Language };

const SILENT: ReadingState = { at: "silent" };

/** Undefined where the browser cannot speak at all. */
const synthesis = () => window.speechSynthesis as SpeechSynthesis | undefined;

function createReading() {
  let state = SILENT;
  /** Ends what is being read; null when nothing is. */
  let silence: (() => void) | null = null;
  const listeners = new Set<() => void>();

  function enter(next: ReadingState) {
    silence?.();
    silence = null;
    state = next;
    for (const listener of listeners) listener();
  }
  const stop = () => {
    if (state !== SILENT) enter(SILENT);
  };

  function speak(speech: SpeechSynthesis, utterances: readonly Utterance[], onNoStart: () => void): () => void {
    const voices = speech.getVoices();
    let isWanted = true;
    let hasStarted = false;
    const queue = utterances.map(({ text, language }) => {
      const utterance = new SpeechSynthesisUtterance(text);
      const voice = chooseVoice(voices, language);
      utterance.voice = voice;
      utterance.lang = voice?.lang ?? LANGUAGE_TAGS[language];
      utterance.onstart = () => {
        hasStarted = true;
      };
      utterance.onend = () => {
        if (isWanted && utterance === queue.at(-1)) stop();
      };
      // One that breaks later leaves nothing being said, which the polling sees.
      utterance.onerror = () => {
        if (isWanted && !hasStarted) onNoStart();
      };
      return utterance;
    });
    for (const utterance of queue) speech.speak(utterance);
    const polling = setInterval(() => {
      if (hasStarted && !speech.speaking && !speech.pending) stop();
    }, POLL_MS);
    const waiting = setTimeout(() => {
      if (!hasStarted) onNoStart();
    }, START_WITHIN_MS);
    return () => {
      isWanted = false;
      clearInterval(polling);
      clearTimeout(waiting);
      speech.cancel();
    };
  }

  return {
    read: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Has to run inside the press: some browsers drop what is said outside one. */
    start(id: string, language: Language, utterances: readonly Utterance[]) {
      const speech = synthesis();
      if (speech === undefined || lacksVoice(speech.getVoices(), language)) {
        enter({ at: "no_voice", id, language });
        return;
      }
      enter({ at: "reading", id, language });
      // A list still empty by then has no voice to fail.
      silence = speak(speech, utterances, () =>
        enter({ at: speech.getVoices().length === 0 ? "no_voice" : "failed", id, language }),
      );
    },
    stop,
    /** Asks for the list of voices, which a browser may fill only then, and goes along with its changes. */
    follow(): () => void {
      const speech = synthesis();
      if (speech === undefined) return () => {};
      const changed = () => {
        const voices = speech.getVoices();
        if (state.at === "silent" || voices.length === 0) return;
        const isLacking = lacksVoice(voices, state.language);
        if (state.at === "reading" && isLacking) enter({ ...state, at: "no_voice" });
        else if (state.at === "no_voice" && !isLacking) stop();
      };
      speech.getVoices();
      speech.addEventListener("voiceschanged", changed);
      return () => speech.removeEventListener("voiceschanged", changed);
    },
  };
}

export type Reading = ReturnType<typeof createReading>;

/** The one reading of the page. It ends when the page is left. */
export function useReading(): Reading {
  const [reading] = useState(createReading);
  useEffect(() => {
    const unfollow = reading.follow();
    window.addEventListener("pagehide", reading.stop);
    return () => {
      window.removeEventListener("pagehide", reading.stop);
      unfollow();
      reading.stop();
    };
  }, [reading]);
  return reading;
}

/** ▶ under an answer, and ■ while that answer is read, for a row that others share. Its texts are in the language of the screen. */
export function ListenButton({
  reading,
  answer,
  texts,
  language,
}: {
  reading: Reading;
  answer: Answer;
  texts: ChatTexts;
  language: Language;
}) {
  const id = useId();
  const state = useSyncExternalStore(reading.subscribe, reading.read, () => SILENT);
  const own = state.at !== "silent" && state.id === id ? state : null;
  const isRead = own?.at === "reading";
  const problem =
    own?.at === "no_voice" ? uiText.no_voice[own.language] : own?.at === "failed" ? uiText.reading_failed : null;
  return (
    <>
      <IconButton
        icon={isRead ? "stop" : "listen"}
        name={uiText[isRead ? "stop_listening" : "listen"][language]}
        className={isRead ? "active" : undefined}
        onClick={() => {
          if (isRead) reading.stop();
          else reading.start(id, answer.language, utterancesOf(answer, texts));
        }}
      />
      <span role="status">{problem?.[language]}</span>
    </>
  );
}
