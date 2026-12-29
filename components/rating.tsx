"use client";

import { type FormEvent, type ReactNode, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { COMMENT_MAX_CHARS } from "../lib/limits.ts";
import type { AccessTexts, ChatTexts, Language, RatedPlace, Thumb } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { errorAction, errorText, type RequestError } from "./error-text.ts";
import { IconButton } from "./icons.tsx";
import type { Listening } from "./listen.tsx";
import { RatingLine } from "./rating-line.tsx";
import type { RatingsOfPage } from "./ratings-state.ts";

const THUMBS: readonly Thumb[] = ["up", "down"];
const THUMB_ICONS = { up: "good", down: "bad" } as const;

/** Asks for another press, save where one cannot help: then it says why. */
function notSaved(error: RequestError, texts: AccessTexts, language: Language): string {
  const isFinal = error.code === "conversation_not_found" || errorAction(error.code) === "write_to";
  return isFinal ? errorText(error, texts, language) : uiText.not_saved[language];
}

/**
 * The row under a version of an answer: its links, then ▶, the two thumbs, each saved by its press alone, and ■. The line under
 * it says what came last, of the reading or of a rating. Under a thumb down with no comment a small button opens the field
 * for one.
 */
export function RatedRow({
  place,
  ratings,
  texts,
  language,
  links,
  listening: { playButton, stopButton, note, dismiss },
}: {
  place: RatedPlace;
  ratings: RatingsOfPage;
  texts: AccessTexts & Pick<ChatTexts, "comment_notice">;
  /** The screen's. */
  language: Language;
  links: ReactNode;
  listening: Listening;
}) {
  const fieldId = useId();
  const noticeId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [comment, setComment] = useState("");
  const downButton = useRef<HTMLButtonElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const { choice, outcome } = ratings.of(place);

  function press(thumb: Thumb) {
    const isTakenBack = choice?.thumb === thumb;
    dismiss();
    setIsOpen(false);
    void ratings.rate(place, isTakenBack ? null : { thumb, comment: null });
  }

  function open() {
    flushSync(() => setIsOpen(true));
    form.current?.scrollIntoView({ block: "nearest" });
    field.current?.focus({ preventScroll: true });
  }

  /** The field goes away with whatever in it had the focus: the button comes back for it, save once a comment stands there. */
  function close() {
    const hadFocus = form.current?.contains(document.activeElement);
    flushSync(() => setIsOpen(false));
    if (hadFocus) (addButton.current ?? downButton.current)?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    dismiss();
    if (!(await ratings.rate(place, { thumb: "down", comment: comment.trim() }))) return;
    // What the visitor has typed since stays.
    if (field.current !== null && field.current.value !== comment) return;
    setComment("");
    close();
  }

  return (
    <>
      <div className="tools">
        {links}
        <div className="listen">
          {playButton}
          {THUMBS.map((thumb) => (
            <IconButton
              key={thumb}
              ref={thumb === "down" ? downButton : null}
              icon={THUMB_ICONS[thumb]}
              name={uiText.rate[thumb][language]}
              aria-pressed={choice?.thumb === thumb}
              onClick={() => press(thumb)}
            />
          ))}
          {stopButton}
        </div>
      </div>
      <div className="rating-status">
        <span role="status">
          {note}
          {note === null && outcome === "saved" && choice !== null ? uiText.saved[language] : null}
          {note !== null || outcome === null || outcome === "saved" ? null : notSaved(outcome, texts, language)}
        </span>
        {choice?.thumb === "down" && choice.comment === null && !isOpen ? (
          <button ref={addButton} type="button" className="small-link" onClick={open}>
            {uiText.add_comment[language]}
          </button>
        ) : null}
      </div>
      {!isOpen && choice !== null && choice.comment !== null ? <RatingLine rating={choice} language={language} /> : null}
      {isOpen ? (
        <form ref={form} className="comment" onSubmit={(event) => void submit(event)}>
          <div className="comment-top">
            <label htmlFor={fieldId}>{uiText.comment_label[language]}</label>
            <IconButton icon="close" name={uiText.close[language]} onClick={close} />
          </div>
          <textarea
            ref={field}
            id={fieldId}
            rows={2}
            maxLength={COMMENT_MAX_CHARS}
            aria-describedby={noticeId}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
          />
          <p role="status">{comment.length < COMMENT_MAX_CHARS ? null : uiText.comment_full[language]}</p>
          <p id={noticeId}>{texts.comment_notice[language]}</p>
          <button type="submit" className="filled" disabled={comment.trim() === ""}>
            {uiText.send[language]}
          </button>
        </form>
      ) : null}
    </>
  );
}
