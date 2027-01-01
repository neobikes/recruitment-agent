"use client";

import { type MouseEvent, type RefObject, useId, useState } from "react";
import type { ChatTexts, Language, Talk } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { closeFromBackdrop } from "./dialog.tsx";
import { errorAction, errorText, NO_ANSWER, readError, type RequestError } from "./error-text.ts";
import { useEscape } from "./escape.ts";

/** Null once the conversation is gone from the server. */
async function requestDeletion(id: string): Promise<RequestError | null> {
  try {
    const response = await fetch("/api/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversation_id: id }),
    });
    return response.ok ? null : await readError(response);
  } catch {
    return NO_ANSWER;
  }
}

/** Asks for another press, save where one cannot help yet, or at all: then it says why. */
function notDeleted(error: RequestError, texts: ChatTexts, language: Language): string {
  const saysWhy = error.code === "conversation_busy" || errorAction(error.code) === "write_to";
  return saysWhy ? errorText(error, texts, language) : uiText.deletion.failed[language];
}

/**
 * The question before a conversation is deleted, opened by `showModal()` on its ref. Escape and a press beside it keep the
 * conversation. While the deletion is on its way nothing closes the dialog, and its buttons do nothing; they are not
 * `disabled`, which would take the focus from them.
 */
export function DeleteTalkDialog({
  ref,
  talk,
  texts,
  language,
  onClose,
  onDeleted,
}: {
  ref: RefObject<HTMLDialogElement | null>;
  talk: Talk;
  texts: ChatTexts;
  language: Language;
  onClose: () => void;
  /** Runs with the dialog still open. */
  onDeleted: () => void;
}) {
  const headingId = useId();
  const leadId = useId();
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<RequestError | null>(null);

  function keep() {
    if (!isDeleting) ref.current?.close();
  }

  useEscape(true, keep, () => ref.current);

  async function confirm({ detail }: MouseEvent) {
    // The second press of a double click belongs to the bin that opened the dialog.
    if (isDeleting || detail > 1) return;
    setIsDeleting(true);
    setError(null);
    const failure = await requestDeletion(talk.id);
    if (failure === null) {
      onDeleted();
      return;
    }
    setError(failure);
    setIsDeleting(false);
  }

  return (
    <dialog
      ref={ref}
      role="alertdialog"
      className="dialog"
      aria-labelledby={headingId}
      aria-describedby={leadId}
      onClose={onClose}
      // The back gesture of a phone closes a dialog without a key.
      onCancel={(event) => {
        if (isDeleting) event.preventDefault();
      }}
      onClick={(event) => {
        if (!isDeleting) closeFromBackdrop(event);
      }}
    >
      <div className="dialog-body">
        <h2 id={headingId}>{uiText.deletion.heading[language]}</h2>
        <p id={leadId}>{texts.delete_lead[language].replace("{title}", () => talk.title)}</p>
        {error === null ? null : (
          <p className="error" role="alert">
            {notDeleted(error, texts, language)}
          </p>
        )}
        <div className="dialog-choice">
          {/* The browser gives the first button the focus. */}
          <button type="button" className="outlined" aria-disabled={isDeleting} onClick={keep}>
            {uiText.deletion.keep[language]}
          </button>
          <button
            type="button"
            className="filled"
            aria-disabled={isDeleting}
            onClick={(event) => void confirm(event)}
          >
            {uiText.deletion.confirm[language]}
          </button>
        </div>
      </div>
    </dialog>
  );
}
