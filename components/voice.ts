/** What reads one answer aloud: the voice of ElevenLabs or one of the browser. Sentences are counted from 0. */
export interface Voice {
  /** Begins, or goes on after a pause. */
  play: () => void;
  pause: () => void;
  /** Ends it for good: nothing more is heard of it, and it tells nothing more. */
  end: () => void;
}

/** What a voice tells the reading, perhaps already inside `play`. */
export interface VoiceEvents {
  /** This sentence is heard now. The first time it comes, the voice has begun. */
  onSentence: (sentence: number) => void;
  onEnd: () => void;
  /** It can go on no more; `from` is the first sentence that was not said whole. */
  onFail: (from: number, why: "no_voice" | "failed") => void;
  /** The browser has paused it by itself: a call, the lock screen, the button of the headphones. */
  onPause: () => void;
}
