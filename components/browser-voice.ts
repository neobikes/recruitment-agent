import { chooseVoice, lacksVoice, voicePiecesOf } from "../lib/speech.ts";
import type { Language, PerLanguage } from "../lib/types.ts";
import type { Voice, VoiceEvents } from "./voice.ts";

// A voice of the browser. It has no pause that every browser keeps, so a pause ends it and it begins its sentence again.

/** The end of a reading is looked for this often: some voices never tell it. */
const POLL_MS = 1000;
/** A reading that has not begun by then has failed. */
const START_WITHIN_MS = 3000;
/** What the browser chooses a voice by when it lists none. */
const LANGUAGE_TAGS: PerLanguage<string> = { pl: "pl-PL", en: "en-US" };

/** Undefined where the browser cannot speak at all. */
export const synthesis = () => globalThis.speechSynthesis as SpeechSynthesis | undefined;

/**
 * Has to run inside a press: Safari on an iPhone speaks later, outside one, only when it has been asked inside one before.
 * Elsewhere nothing is asked.
 */
export function allowBrowserVoice() {
  if ("audioSession" in navigator) synthesis()?.speak(new SpeechSynthesisUtterance(""));
}

export function browserVoice(
  { sentences, language, from }: { sentences: readonly string[]; language: Language; from: number },
  { onSentence, onEnd, onFail }: Pick<VoiceEvents, "onSentence" | "onEnd" | "onFail">,
): Voice {
  let sentence = from;
  /** Ends what is being said; null when nothing is. */
  let silence: (() => void) | null = null;

  function pause() {
    silence?.();
    silence = null;
  }

  function fail(why: "no_voice" | "failed") {
    pause();
    onFail(sentence, why);
  }

  function speak(speech: SpeechSynthesis) {
    let isWanted = true;
    let hasStarted = false;
    const voice = chooseVoice(speech.getVoices(), language);
    const end = () => {
      if (!isWanted) return;
      pause();
      onEnd();
    };
    const notStarted = () => {
      // A list still empty by now has no voice to fail.
      if (isWanted && !hasStarted) fail(speech.getVoices().length === 0 ? "no_voice" : "failed");
    };
    const pieces = sentences.flatMap((said, at) => (at < sentence ? [] : voicePiecesOf(said).map((text) => ({ text, at }))));
    const queue = pieces.map(({ text, at }) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = voice;
      utterance.lang = voice?.lang ?? LANGUAGE_TAGS[language];
      utterance.onstart = () => {
        if (!isWanted) return;
        const isNew = !hasStarted || at !== sentence;
        hasStarted = true;
        sentence = at;
        if (isNew) onSentence(at);
      };
      // One that breaks after the first has begun leaves nothing being said, which the polling sees.
      utterance.onerror = notStarted;
      return utterance;
    });
    const last = queue.at(-1);
    if (last !== undefined) last.onend = end;

    const listChanged = () => {
      if (lacksVoice(speech.getVoices(), language)) fail("no_voice");
    };
    speech.addEventListener("voiceschanged", listChanged);
    const polling = setInterval(() => {
      if (hasStarted && !speech.speaking && !speech.pending) end();
    }, POLL_MS);
    const waiting = setTimeout(notStarted, START_WITHIN_MS);
    silence = () => {
      isWanted = false;
      speech.removeEventListener("voiceschanged", listChanged);
      clearInterval(polling);
      clearTimeout(waiting);
      speech.cancel();
    };
    for (const utterance of queue) speech.speak(utterance);
  }

  return {
    play() {
      const speech = synthesis();
      if (speech === undefined || lacksVoice(speech.getVoices(), language)) {
        fail("no_voice");
        return;
      }
      // What another page or an empty utterance has left in the queue would hold this one up.
      speech.cancel();
      speak(speech);
    },
    pause,
    end: pause,
  };
}
