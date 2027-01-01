"use client";

import { type ComponentProps, type FormEvent, type ReactNode, type RefObject, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { COMMENT_MAX_CHARS } from "../lib/limits.ts";
import type { AccessTexts, ChatTexts, Language, RatedPlace, Thumb } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { type Copying, copyNote } from "./copy.ts";
import { errorAction, errorText, type RequestError } from "./error-text.ts";
import { useEscape } from "./escape.ts";
import { useGrowing } from "./growing.ts";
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

/** A component of its own, for the field comes and goes with the form. */
function CommentField({
  field,
  value,
  ...textarea
}: Omit<ComponentProps<"textarea">, "ref" | "value"> & {
  field: RefObject<HTMLTextAreaElement | null>;
  value: string;
}) {
  useGrowing(field, value);
  return <textarea {...textarea} ref={field} value={value} />;
}

/**
 * The row under a version of an answer: its links, then ▶, the two thumbs, each saved by its press alone, the copy and ■. The
 * line under it says what came last, of the reading, of a rating or of a copying. Under a thumb down a small button opens the
 * field of the comment.
 */
export function RatedRow({
  place,
  ratings,
  texts,
  language,
  links,
  listening: { playButton, stopButton, note, dismiss },
  copying,
  copied,
}: {
  place: RatedPlace;
  ratings: RatingsOfPage;
  texts: AccessTexts & Pick<ChatTexts, "comment_notice">;
  /** The screen's. */
  language: Language;
  links: ReactNode;
  listening: Listening;
  copying: Copying;
  /** What is copied of the version. */
  copied: string;
}) {
  const fieldId = useId();
  const noticeId = useId();
  const [isOpen, setIsOpen] = useState(false);
  /** What the visitor typed and has not sent; null while the field holds the comment that stands. */
  const [draft, setDraft] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const downButton = useRef<HTMLButtonElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const { choice, outcome } = ratings.of(place);
  const standing = choice?.comment ?? null;
  const comment = draft ?? standing ?? "";
  // A copying first: every other press takes its words away, so while they stand it came last.
  const said = copyNote(copying.state, language) ?? note ?? ratingNote();

  function ratingNote(): string | null {
    if (outcome === null) return null;
    if (outcome !== "saved") return notSaved(outcome, texts, language);
    return uiText[choice === null ? "rating_removed" : "saved"][language];
  }

  function dismissNotes() {
    dismiss();
    copying.reset();
  }

  function press(thumb: Thumb) {
    const isTakenBack = choice?.thumb === thumb;
    dismissNotes();
    // Any press takes the comment away; its words wait in the field.
    setDraft(comment.trim() === "" ? standing : comment);
    setIsOpen(false);
    void ratings.rate(place, isTakenBack ? null : { thumb, comment: null });
  }

  function copy() {
    dismiss();
    ratings.dismissSaved(place);
    void copying.copy(copied);
  }

  function open() {
    flushSync(() => setIsOpen(true));
    form.current?.scrollIntoView({ block: "nearest" });
    field.current?.focus({ preventScroll: true });
  }

  /**
   * The field goes away with whatever in it had the focus: the button comes back for it, save where the thumb was not saved.
   * One left empty opens again with the comment that stands.
   */
  function close() {
    const hadFocus = form.current?.contains(document.activeElement);
    flushSync(() => {
      setIsOpen(false);
      setDraft((typed) => (typed?.trim() === "" ? null : typed));
    });
    if (hadFocus) (addButton.current ?? downButton.current)?.focus();
  }

  useEscape(isOpen, close, () => form.current);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    dismissNotes();
    const trimmed = comment.trim();
    setIsSending(true);
    const isSaved = await ratings.rate(place, { thumb: "down", comment: trimmed === "" ? null : trimmed });
    setIsSending(false);
    if (!isSaved) return;
    // What the visitor has typed since stays, and so do the words of a comment that a thumb has taken away meanwhile.
    if (field.current?.value !== comment) return;
    setDraft(null);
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
          <IconButton icon="copy" name={uiText.copy_answer[language]} onClick={copy} />
          {stopButton}
        </div>
      </div>
      <div className="rating-status">
        <span role="status">{said}</span>
        {choice?.thumb === "down" && !isOpen ? (
          <button ref={addButton} type="button" className="small-link" onClick={open}>
            {uiText[standing === null ? "add_comment" : "edit_comment"][language]}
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
          <CommentField
            field={field}
            id={fieldId}
            rows={2}
            maxLength={COMMENT_MAX_CHARS}
            aria-describedby={noticeId}
            value={comment}
            onChange={(event) => setDraft(event.target.value)}
          />
          <p role="status">{comment.length < COMMENT_MAX_CHARS ? null : uiText.comment_full[language]}</p>
          <p id={noticeId}>{texts.comment_notice[language]}</p>
          {/* On while it sends: a comment sent empty no longer stands, and a button turned off would lose the focus. */}
          <button
            type="submit"
            className="filled"
            disabled={comment.trim() === "" && standing === null && !isSending}
          >
            {uiText.send[language]}
          </button>
        </form>
      ) : null}
    </>
  );
}
