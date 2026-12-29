"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { readingOf } from "../lib/speech.ts";
import type { Answer, ChatTexts, Language, RatedPlace, Style } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { IconButton } from "./icons.tsx";
import { createReading, type ReadingState } from "./reading.ts";
import { markIn } from "./reading-mark.ts";

// An answer read aloud, after a press alone and one in the page at a time: its buttons, its words and its mark.

export type Reading = ReturnType<typeof createReading>;

const SILENT: ReadingState = { at: "silent" };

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

/** What the page says of a reading; null when there is nothing to say. */
function noteOf(state: Exclude<ReadingState, { at: "silent" }>, language: Language): string | null {
  switch (state.at) {
    case "no_voice":
      return uiText.no_voice[state.language][language];
    case "failed":
      return uiText.reading_failed[language];
    case "reading":
      return state.isLate ? uiText.preparing_voice[language] : null;
    case "paused":
      return null;
  }
}

export interface Listening {
  /** For the element of the answer, in which the mark is made. */
  answerId: string;
  /** ▶, which pauses its reading and goes on with it. */
  playButton: ReactNode;
  /** ■, whose cell keeps its room while nothing is read. */
  stopButton: ReactNode;
  note: string | null;
  /** Takes a note about a voice that did not read away. */
  dismiss: () => void;
}

/** The reading of one version of an answer. The names of its buttons are in the language of the screen. */
export function useListening({
  reading,
  answer,
  style,
  place: { conversationId, turn, style: styleName },
  texts,
  language,
  onPress,
}: {
  reading: Reading;
  answer: Answer;
  style: Style;
  place: RatedPlace;
  texts: ChatTexts;
  language: Language;
  /** ▶ is pressed, whatever it does then. */
  onPress: () => void;
}): Listening {
  const id = useId();
  const answerId = `${id}-${styleName}`;
  const state = useSyncExternalStore(reading.subscribe, reading.read, () => SILENT);
  const own = state.at !== "silent" && state.id === answerId ? state : null;
  const open = own?.at === "reading" || own?.at === "paused" ? own : null;
  const isOpen = open !== null;
  const places = open?.places ?? null;
  const isMarked = places !== null;

  const mark = useRef<ReturnType<typeof markIn> | null>(null);
  useLayoutEffect(() => {
    const element = document.getElementById(answerId);
    if (!isMarked || element === null) return;
    const made = markIn(element);
    mark.current = made;
    return () => {
      made.end();
      mark.current = null;
    };
  }, [isMarked, answerId]);
  // After every render: one that hides the numbers makes the text anew.
  useLayoutEffect(() => {
    if (places !== null) mark.current?.show(places);
  });

  const play = useRef<HTMLButtonElement>(null);
  const stop = useRef<HTMLButtonElement>(null);
  // ■ goes away under the focus; it still has it here.
  useLayoutEffect(() => {
    if (!isOpen && document.activeElement === stop.current) play.current?.focus();
  }, [isOpen]);

  useEffect(() => () => reading.leave(answerId), [reading, answerId]);

  const isRead = open?.at === "reading";
  const name = uiText[isRead ? "pause_reading" : isOpen ? "resume_reading" : "listen"][language];
  return {
    answerId,
    playButton: (
      <IconButton
        ref={play}
        icon={isRead ? "pause" : "listen"}
        name={name}
        className={isOpen ? "active" : undefined}
        onClick={() => {
          onPress();
          reading.press({
            id: answerId,
            place: { conversation_id: conversationId, turn, ...style },
            language: answer.language,
            sentences: readingOf(answer, texts),
          });
        }}
      />
    ),
    stopButton: (
      <IconButton
        ref={stop}
        icon="stop"
        name={uiText.stop_reading[language]}
        className={isOpen ? undefined : "absent"}
        onClick={reading.stop}
      />
    ),
    note: own === null ? null : noteOf(own, language),
    dismiss: () => reading.dismiss(answerId),
  };
}
