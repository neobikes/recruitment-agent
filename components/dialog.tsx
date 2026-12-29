"use client";

import { type MouseEvent, type ReactNode, type RefObject, useId } from "react";
import type { Language } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";

/**
 * Closes a modal dialog with a press beside it. Its body fills it, so a press on the dialog itself is one on its backdrop;
 * the second one of a double click belongs to the button that opened it.
 */
export function closeFromBackdrop(event: MouseEvent<HTMLDialogElement>) {
  if (event.target === event.currentTarget && event.detail <= 1) event.currentTarget.close();
}

/** Without the first focus the browser gives it to the first button or link, and scrolls a long dialog down to it. */
function takeFirstFocus(heading: HTMLElement | null) {
  // React writes no such attribute itself.
  heading?.setAttribute("autofocus", "");
}

/** A modal dialog, opened by `showModal()` on its ref; Escape, the button and a press beside it close it. */
export function Dialog({
  ref,
  heading,
  language,
  onClose,
  children,
}: {
  ref: RefObject<HTMLDialogElement | null>;
  heading: string;
  language: Language;
  onClose?: () => void;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={headingId}
      onClose={onClose}
      onClick={closeFromBackdrop}
    >
      <div className="dialog-body">
        <h2 ref={takeFirstFocus} id={headingId} tabIndex={-1}>
          {heading}
        </h2>
        {children}
        <button type="button" className="outlined" onClick={() => ref.current?.close()}>
          {uiText.close[language]}
        </button>
      </div>
    </dialog>
  );
}
