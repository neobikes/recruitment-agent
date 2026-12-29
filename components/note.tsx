"use client";

import { useState, type ReactNode, type RefObject } from "react";
import { noteOf, noteText, type NoteQuote } from "../lib/note.ts";
import type { ChatTexts, Language, ShownTurn } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { Dialog } from "./dialog.tsx";

function NotePart({ heading, empty, children }: { heading: string; empty: string; children: ReactNode[] }) {
  return (
    <section className="note-part">
      <h3>{heading}</h3>
      {children.length === 0 ? <p className="note-empty">{empty}</p> : <ul>{children}</ul>}
    </section>
  );
}

// The approved text is Polish, whatever the language of the screen.
function quoteItem({ title, quote }: NoteQuote) {
  return (
    <li key={`${title}\n${quote}`} lang="pl">
      <strong>{title}</strong>
      <span>„{quote}”</span>
    </li>
  );
}

/** The note of the conversation, to read and to copy; opened by `showModal()` on its ref. */
export function NoteDialog({
  ref,
  turns,
  texts,
  language,
}: {
  ref: RefObject<HTMLDialogElement | null>;
  turns: readonly ShownTurn[];
  texts: ChatTexts;
  language: Language;
}) {
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const note = noteOf(turns);
  const title = texts.note_title[language];
  const toAsk = texts.note_to_ask[language];
  const empty = uiText.note_empty[language];

  async function copyNote() {
    try {
      await navigator.clipboard.writeText(noteText(note, { title, toAsk }, language));
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
  }

  return (
    <Dialog ref={ref} heading={title} language={language} onClose={() => setCopy("idle")}>
      <NotePart heading={uiText.note_established[language]} empty={empty}>
        {note.established.map(quoteItem)}
      </NotePart>
      <NotePart heading={uiText.note_limits[language]} empty={empty}>
        {note.limits.map(quoteItem)}
      </NotePart>
      <NotePart heading={toAsk} empty={empty}>
        {note.toAsk.map(({ question, gaps, language: spoken }, index) => (
          // The same question can stand here twice, so its place is the key.
          <li key={index} lang={spoken}>
            <strong>{question}</strong>
            <span>{gaps.join(" ")}</span>
          </li>
        ))}
      </NotePart>
      <div className="copy-row">
        <button type="button" className="filled" onClick={() => void copyNote()}>
          {uiText.copy_note[language]}
        </button>
        <span role="status">
          {copy === "idle" ? null : uiText[copy === "copied" ? "copied" : "copy_failed"][language]}
        </span>
      </div>
    </Dialog>
  );
}
