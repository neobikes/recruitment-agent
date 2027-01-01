"use client";

import {
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { formatCount } from "../lib/format.ts";
import type { MannerState } from "../lib/kept-manner.ts";
import { MESSAGE_COUNT_FROM, MESSAGE_MAX_CHARS, messageLength } from "../lib/limits.ts";
import type { ChatTexts, Language } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { DictateButton, DictationNote, DictationStrip, type Dictation } from "./dictation.tsx";
import { losesFocusWith, useEscape } from "./escape.ts";
import { useGrowing } from "./growing.ts";
import { MannerIcons, MindPanel } from "./manner.tsx";
import type { Manner } from "./manner-state.ts";
import { PressButton } from "./press-button.tsx";
import type { Tip } from "./tooltip.tsx";

/**
 * Whether the icons in the box have a row of their own under the text. The stylesheet moves them there by itself once the
 * text no longer fits beside them, and only then may the text take the place kept for the microphone.
 */
function useIconsRow(field: RefObject<HTMLTextAreaElement | null>) {
  const icons = useRef<HTMLDivElement>(null);
  const [isOwnRow, setIsOwnRow] = useState(false);
  useEffect(() => {
    const box = icons.current?.parentElement;
    if (!box) return;
    // Every move of the icons changes the height of the box.
    const observer = new ResizeObserver(() => {
      if (icons.current === null || field.current === null || box.offsetHeight === 0) return;
      setIsOwnRow(icons.current.offsetTop >= field.current.offsetTop + field.current.offsetHeight);
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [field]);
  return { icons, isOwnRow };
}

/** How long the question is, once it nears the limit, and past it what to cut; null before that. */
function lengthText(input: string, language: Language): string | null {
  const length = messageLength(input);
  if (length < MESSAGE_COUNT_FROM) return null;
  const over = length - MESSAGE_MAX_CHARS;
  return uiText[over > 0 ? "length_over" : "length_count"][language]
    .replace("{n}", () => formatCount(length, language))
    .replace("{max}", () => formatCount(MESSAGE_MAX_CHARS, language))
    .replace("{over}", () => formatCount(over, language));
}

const ANNOUNCED_AFTER_MS = 1000;

/** Says `text` to a screen reader once it has stood for a while: said with every key, it would drown the typing. */
function LengthAnnouncer({ text }: { text: string | null }) {
  const [announced, setAnnounced] = useState(text);
  useEffect(() => {
    const waiting = setTimeout(() => setAnnounced(text), ANNOUNCED_AFTER_MS);
    return () => clearTimeout(waiting);
  }, [text]);
  return (
    <p className="visually-hidden" role="status">
      {announced}
    </p>
  );
}

/** The foot of the chat: the field of the question, with how the answers are to be. */
export function Composer({
  texts,
  email,
  language,
  busy,
  field,
  describedBy,
  input,
  onInput,
  dictation,
  onSubmit,
  onRestyle,
  mannerState,
  manner,
  mindOpen,
  onMindOpen,
  tip,
  children,
}: {
  texts: ChatTexts;
  /** The candidate's, to write to when nothing here can help. */
  email: string;
  language: Language;
  /** An answer or a rewrite is on its way. */
  busy: boolean;
  field: RefObject<HTMLTextAreaElement | null>;
  /** The id of what the visitor is asked not to type. */
  describedBy: string;
  input: string;
  onInput: (input: string) => void;
  dictation: Dictation;
  onSubmit: () => void;
  /** Asks for the last answer in the style of the switch; null when there is nothing to ask for. */
  onRestyle: ((focusField: boolean) => void) | null;
  mannerState: MannerState;
  manner: Manner;
  mindOpen: boolean;
  onMindOpen: (open: boolean) => void;
  tip: Tip;
  /** Stands above all of it: what is announced, and an error. */
  children: ReactNode;
}) {
  const panelId = useId();
  const foot = useRef<HTMLElement>(null);
  const mindButton = useRef<HTMLButtonElement>(null);
  const { icons, isOwnRow } = useIconsRow(field);
  useGrowing(field, input);
  const length = lengthText(input, language);

  function send(focusField: boolean) {
    const isEmpty = input.trim() === "";
    if (isEmpty || focusField) field.current?.focus();
    if (!isEmpty) onSubmit();
  }

  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      onSubmit();
    }
  }

  function openMind(open: boolean) {
    if (!open && losesFocusWith(document.getElementById(panelId))) mindButton.current?.focus();
    onMindOpen(open);
  }

  useEscape(mindOpen, () => openMind(false), () => foot.current);

  return (
    <footer ref={foot} className="composer">
      {children}
      {onRestyle === null ? null : (
        <PressButton className="outlined restyle-button" disabled={busy} onPress={onRestyle}>
          {uiText.restyle[language]}
        </PressButton>
      )}
      {mindOpen ? (
        <MindPanel
          id={panelId}
          state={mannerState}
          manner={manner}
          onClose={() => openMind(false)}
          texts={texts}
          language={language}
        />
      ) : null}
      {dictation.isOpen ? <DictationStrip dictation={dictation} language={language} /> : null}
      {length === null || dictation.isOpen ? null : <p className="length">{length}</p>}
      {/* Hidden, not taken away: it keeps the caret, where a dictated text lands. */}
      <div className="ask" hidden={dictation.isOpen}>
        <div
          className={isOwnRow ? "field icons-under" : "field"}
          onClick={(event) => {
            // The box looks like the field, and holds places that belong to nothing in it.
            if (event.target === event.currentTarget || event.target === icons.current) field.current?.focus();
          }}
        >
          <div ref={icons} className="field-icons">
            <MannerIcons
              state={mannerState}
              manner={manner}
              panelId={panelId}
              isOpen={mindOpen}
              mindButton={mindButton}
              onSay={(text) => {
                // Over the whole foot: the same press may bring a button over the field.
                if (foot.current !== null) tip.say(foot.current, text);
              }}
              onOpen={openMind}
              language={language}
            />
          </div>
          <textarea
            ref={field}
            name="message"
            rows={1}
            // The page keeps the text itself: one the browser brought back with „back” would stand there unknown to it.
            autoComplete="off"
            placeholder={texts.placeholder[language]}
            aria-label={uiText.field_label[language]}
            aria-describedby={describedBy}
            value={input}
            onChange={(event) => onInput(event.target.value)}
            onKeyDown={keyDown}
          />
          <DictateButton dictation={dictation} language={language} />
        </div>
        {/* With an empty field it only gives that the focus. */}
        <PressButton className="send" disabled={busy} onPress={send}>
          {uiText.send[language]}
        </PressButton>
        {/* Not before the box, where the stylesheet looks for what stands over it. */}
        <LengthAnnouncer text={length} />
      </div>
      <DictationNote dictation={dictation} texts={texts} email={email} language={language} />
    </footer>
  );
}
