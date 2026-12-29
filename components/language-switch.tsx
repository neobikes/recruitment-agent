"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { Language } from "../lib/types.ts";
import { UI_LANGUAGE_COOKIE, UI_LANGUAGES, uiText } from "../lib/ui-text.ts";

const COOKIE_MAX_AGE_S = 60 * 24 * 60 * 60;

export interface LanguageLoad {
  /** From the choice until the page stands in the language chosen last. */
  isLoading: boolean;
  choose: (chosen: Language) => void;
}

/**
 * Changes the language of the screen alone: an answer follows the language of its question. The page is rendered again on
 * the server and keeps the state of the chat: a typed question and an answer on its way. One load runs at a time, because
 * Next.js may answer a second one with a load of the whole document, which keeps nothing.
 */
export function useLanguageLoad(language: Language): LanguageLoad {
  const router = useRouter();
  const [isRunning, start] = useTransition();
  /** Another language was chosen while a load was running. */
  const [isNext, setIsNext] = useState(false);
  const last = useRef(language);

  useEffect(() => {
    if (isRunning || !isNext) return;
    setIsNext(false);
    start(() => router.refresh());
  }, [isRunning, isNext, router]);

  return {
    isLoading: isRunning || isNext,
    choose(chosen) {
      document.cookie = `${UI_LANGUAGE_COOKIE}=${chosen}; Path=/; Max-Age=${COOKIE_MAX_AGE_S}; Secure; SameSite=Lax`;
      if (chosen === last.current) return;
      last.current = chosen;
      if (isRunning) setIsNext(true);
      else start(() => router.refresh());
    },
  };
}

export function LanguageButtons({ language, onChoose }: { language: Language; onChoose: (chosen: Language) => void }) {
  return (
    <div className="language-switch" role="group" aria-label={uiText.language_switch[language]}>
      {UI_LANGUAGES.map((option) => (
        <button key={option} type="button" aria-pressed={option === language} onClick={() => onChoose(option)}>
          {option.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

/** The switch of a page that does not have to know when the load is over. */
export function LanguageSwitch({ language }: { language: Language }) {
  const { choose } = useLanguageLoad(language);
  return <LanguageButtons language={language} onChoose={choose} />;
}
