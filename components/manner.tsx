"use client";

import { type Ref, useId } from "react";
import { MIND_MAX_CHARS } from "../lib/limits.ts";
import type { ChatTexts, Language, MindNote, MindRepeat } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { Icon, IconButton } from "./icons.tsx";
import type { Manner, MannerState } from "./manner-state.ts";
import { PressButton } from "./press-button.tsx";

const REPEATS: readonly MindRepeat[] = ["always", "once"];

/** The two icons in the box of the field: the switch of the short style, and what opens the panel of the note. */
export function MannerIcons({
  state: { style, note },
  manner,
  panelId,
  isOpen,
  mindButton,
  onSay,
  onOpen,
  language,
}: {
  state: MannerState;
  manner: Manner;
  panelId: string;
  /** Whether the panel is open. */
  isOpen: boolean;
  mindButton: Ref<HTMLButtonElement>;
  /** Says for a while what a touch has changed: a touch screen has no tooltips. */
  onSay: (text: string) => void;
  onOpen: (open: boolean) => void;
  language: Language;
}) {
  const name = uiText.concise[language];
  return (
    <>
      <PressButton
        role="switch"
        className="icon-button"
        aria-label={name}
        aria-checked={style.concise}
        data-tip={name}
        // Only after a touch or a pen the field may not take the focus.
        onPress={(mayFocusField) => {
          manner.setConcise(!style.concise);
          if (!mayFocusField) onSay(uiText[style.concise ? "concise_off" : "concise_on"][language]);
        }}
      >
        <Icon name="concise" />
      </PressButton>
      <IconButton
        ref={mindButton}
        icon="mind"
        name={note === null ? uiText.mind[language] : `${uiText.mind_name[language]}: ${note.text}`}
        className={note === null ? undefined : "on"}
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        onClick={() => onOpen(!isOpen)}
      />
    </>
  );
}

/** Stands over the field: the note, how long it holds, and what turns it on and off. */
export function MindPanel({
  id,
  state: { note, draft },
  manner,
  onClose,
  texts,
  language,
}: {
  id: string;
  state: MannerState;
  manner: Manner;
  onClose: () => void;
  texts: ChatTexts;
  language: Language;
}) {
  const headingId = useId();
  const repeatName = useId();
  return (
    <section id={id} className="mind-panel" aria-labelledby={headingId}>
      <div className="mind-panel-top">
        <h2 id={headingId}>{uiText.mind_heading[language]}</h2>
        <IconButton icon="close" name={uiText.close[language]} onClick={onClose} />
      </div>
      <textarea
        autoFocus
        rows={2}
        maxLength={MIND_MAX_CHARS}
        placeholder={uiText.mind_placeholder[language]}
        aria-labelledby={headingId}
        value={draft.text}
        onChange={(event) => manner.edit({ ...draft, text: event.target.value } satisfies MindNote)}
      />
      <p role="status">{draft.text.length < MIND_MAX_CHARS ? null : uiText.mind_full[language]}</p>
      <div role="radiogroup" aria-labelledby={headingId}>
        {REPEATS.map((repeat) => (
          <label key={repeat}>
            <input
              type="radio"
              name={repeatName}
              checked={draft.repeat === repeat}
              onChange={() => manner.edit({ ...draft, repeat })}
            />
            {uiText.mind_repeat[repeat][language]}
          </label>
        ))}
      </div>
      <p>{uiText.mind_effect[language]}</p>
      <p>{texts.mind_data[language]}</p>
      <div className="mind-panel-foot">
        {note === null ? null : (
          <button
            type="button"
            className="outlined"
            onClick={() => {
              manner.turnOff();
              onClose();
            }}
          >
            {uiText.mind_turn_off[language]}
          </button>
        )}
        <button
          type="button"
          className="filled"
          disabled={draft.text.trim() === ""}
          onClick={() => {
            manner.turnOn();
            onClose();
          }}
        >
          {uiText[note === null ? "mind_turn_on" : "mind_change"][language]}
        </button>
      </div>
    </section>
  );
}
