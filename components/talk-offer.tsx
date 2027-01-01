"use client";

import { useEffect, useId, useRef } from "react";
import { talkMail } from "../lib/mail-link.ts";
import { longDay, offeredDays, shortDay } from "../lib/talk-days.ts";
import type { Language, TalkTexts } from "../lib/types.ts";
import { copyNote, useCopy } from "./copy.ts";
import { Icon } from "./icons.tsx";
import { useToday } from "./today.ts";

const OTHER = "other";

/** Days for a talk and a ready mail that proposes the chosen one. It books nothing, and nothing of it is stored. */
export function TalkOffer({
  texts,
  email,
  language,
  chosen,
  onChoose,
  open = null,
  served = null,
}: {
  texts: TalkTexts;
  email: string;
  language: Language;
  /** A day, or `OTHER`; null for the first day. One that is no longer offered gives way to the first. */
  chosen: string | null;
  onChoose: (chosen: string) => void;
  /** What the answer beside it left open, for the same mail. */
  open?: string | null;
  /** The day the server drew the page on, where the offer has to stand before the page starts. */
  served?: string | null;
}) {
  const id = useId();
  const today = useToday(served);
  const copying = useCopy();
  const group = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Buttons the server drew are live before the page starts: a day pressed until then, or put back by the browser after
    // „back”, is chosen on the screen alone, and the mail would propose another.
    const shown = group.current?.querySelector<HTMLInputElement>("input:checked");
    if (shown && !shown.defaultChecked) onChoose(shown.value);
  }, [onChoose]);
  if (today === null) return null;
  const days = offeredDays(today);
  const picked = chosen === OTHER || (chosen !== null && days.includes(chosen)) ? chosen : days[0];
  const mail = talkMail(texts, { email, day: picked === OTHER ? null : picked, open, language });
  const choices = [
    // Its name holds the words on the button, for whoever chooses it by saying them.
    ...days.map((day) => ({ value: day, label: shortDay(day, language), name: `${shortDay(day, language)}, ${longDay(day, language)}` })),
    { value: OTHER, label: texts.other_day[language], name: texts.other_day[language] },
  ];
  return (
    <div className="talk-offer" lang={language}>
      <p id={id}>{texts.heading[language]}</p>
      <div ref={group} className="talk-days" role="radiogroup" aria-labelledby={id}>
        {choices.map(({ value, label, name }) => (
          <label key={value}>
            <input
              type="radio"
              name={id}
              value={value}
              className="visually-hidden"
              aria-label={name}
              checked={value === picked}
              onChange={() => {
                copying.reset();
                onChoose(value);
              }}
            />
            {label}
          </label>
        ))}
      </div>
      <div className="talk-mail">
        <a className="filled" href={mail.href}>
          <Icon name="mail" size={18} />
          {texts.button[language].replace("{email}", () => email)}
        </a>
        <button type="button" className="outlined" onClick={() => void copying.copy(mail.text)}>
          <Icon name="copy" size={18} />
          {texts.copy[language]}
        </button>
      </div>
      <p className="talk-status" role="status">
        {copyNote(copying.state, language)}
      </p>
      <p className="aside">{texts.note[language]}</p>
    </div>
  );
}
