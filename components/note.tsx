"use client";

import type { ReactNode, RefObject } from "react";
import { noteOf, noteText, QUOTATION } from "../lib/note.ts";
import type { ChatTexts, Language, ShownTurn } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { copyNote, useCopy } from "./copy.ts";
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
function quoteItem(quote: string) {
  return (
    <li key={quote} lang="pl">
      {QUOTATION.pl(quote)}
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
  const { state: copyState, copy, reset } = useCopy();
  const note = noteOf(turns);
  const title = texts.note_title[language];
  const toAsk = texts.note_to_ask[language];
  const empty = uiText.note_empty[language];

  return (
    <Dialog ref={ref} heading={title} language={language} onClose={reset}>
      <div className="copy-row">
        <button type="button" className="filled" onClick={() => void copy(noteText(note, { title, toAsk }, language))}>
          {uiText.copy_note[language]}
        </button>
        <span role="status">{copyNote(copyState, language)}</span>
      </div>
      <NotePart heading={uiText.note_established[language]} empty={empty}>
        {note.established.map(({ title: heading, titleLanguage, quotes }, index) => (
          // A group never moves, and nothing promises that two fragments have two titles.
          <li key={index}>
            <strong lang={titleLanguage}>{heading}</strong>
            <ul>{quotes.map(quoteItem)}</ul>
          </li>
        ))}
      </NotePart>
      <NotePart heading={uiText.note_limits[language]} empty={empty}>
        {note.limits.map(quoteItem)}
      </NotePart>
      <NotePart heading={toAsk} empty={empty}>
        {note.toAsk.map(({ question, gaps, language: spoken }) => (
          <li key={question} lang={spoken}>
            <strong>{question}</strong>
            <span>{gaps.join(" ")}</span>
          </li>
        ))}
      </NotePart>
    </Dialog>
  );
}
