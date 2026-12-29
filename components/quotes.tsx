"use client";

import { createContext, type ReactNode, useContext, useId, useState } from "react";
import { flushSync } from "react-dom";
import { quoteOrder } from "../lib/quotes.ts";
import type { Answer, Language } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { Icon } from "./icons.tsx";

// The quotes of a turn and the numbers in its answers that lead to them. A rewrite of an answer keeps its quotes, so all
// versions of an answer share one list, and one scope stands around the turn.

interface Quotes {
  /** The number of a quote on the screen, by its index in the answer's `sources`. */
  numberOf: (source: number) => number;
  idOf: (source: number) => string;
  /** Of the number `source` in one part of one version. */
  numberId: (place: string, source: number) => string;
  /** The indices of the sources, in the order of their numbers. */
  order: readonly number[];
  /** Whether a list that folds is unfolded. */
  isOpen: boolean;
  toggle: () => void;
  /** The quote whose number was pressed. */
  marked: number | null;
  /** Shows the quote of a number that was pressed in `place`, and gives it the focus. */
  show: (place: string, source: number) => void;
  /** Gives the focus back to that number. */
  back: () => void;
}

const QuotesContext = createContext<Quotes | null>(null);

function useQuotes(): Quotes {
  const quotes = useContext(QuotesContext);
  if (quotes === null) throw new Error("an answer stands outside a QuotesScope");
  return quotes;
}

function focusOn(id: string) {
  const element = document.getElementById(id);
  if (element === null) throw new Error(`nothing on the page has the id ${id}`);
  element.scrollIntoView({ block: "nearest" });
  element.focus({ preventScroll: true });
}

/**
 * `answer` is the first version; with `isOpenAtFirst` its list stands unfolded until the visitor folds it. Where the quotes are
 * not `areShown`, none stays marked.
 */
export function QuotesScope({
  answer,
  isOpenAtFirst,
  areShown,
  children,
}: {
  answer: Answer;
  isOpenAtFirst: boolean;
  areShown: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const [chosen, setChosen] = useState<boolean | null>(null);
  const [pressed, setPressed] = useState<{ place: string; source: number } | null>(null);
  if (!areShown && pressed !== null) setPressed(null);
  const isOpen = chosen ?? isOpenAtFirst;
  const order = quoteOrder(answer);
  const idOf = (source: number) => `${id}-quote-${source}`;
  const numberId = (place: string, source: number) => `${id}-${place}-${source}`;
  const quotes: Quotes = {
    numberOf: (source) => order.indexOf(source) + 1,
    idOf,
    numberId,
    order,
    isOpen,
    toggle: () => setChosen(!isOpen),
    marked: pressed?.source ?? null,
    show(place, source) {
      flushSync(() => {
        setChosen(true);
        setPressed({ place, source });
      });
      focusOn(idOf(source));
    },
    back() {
      if (pressed === null) return;
      // First the mark goes, with the height of its button, so that the number is found where it stays.
      flushSync(() => setPressed(null));
      focusOn(numberId(pressed.place, pressed.source));
    },
  };
  return <QuotesContext value={quotes}>{children}</QuotesContext>;
}

/** A longer last word may wrap, so its number is not kept beside it. */
const GLUED_MAX_CHARS = 24;

/** A part of an answer and the numbers of its quotes after it, the first never alone in a line. */
export function QuotedText({
  text,
  sources,
  place,
  language,
}: {
  text: string;
  /** Indices of the answer's `sources`; none where no number is to stand. */
  sources: readonly number[];
  /** Names the version and the part, for the way back. */
  place: string;
  language: Language;
}) {
  const { numberOf, numberId, show } = useQuotes();
  const [first, ...others] = [...sources]
    .sort((left, right) => numberOf(left) - numberOf(right))
    .map((source) => (
      <button
        key={source}
        id={numberId(place, source)}
        type="button"
        className="number"
        aria-label={`${uiText.quote[language]} ${numberOf(source)}`}
        onClick={() => show(place, source)}
      >
        {numberOf(source)}
      </button>
    ));
  if (first === undefined) return text;
  const lastWord = /\S*$/.exec(text)?.[0] ?? "";
  if (lastWord.length > GLUED_MAX_CHARS) {
    return (
      <>
        {text}
        {first}
        {others}
      </>
    );
  }
  return (
    <>
      {text.slice(0, text.length - lastWord.length)}
      <span className="glued">
        {lastWord}
        {first}
      </span>
      {others}
    </>
  );
}

/**
 * The quotes an answer rests on. Where `isFoldable`, the stylesheet folds them under the answer in a narrow row, behind a
 * button in the place of the heading, and shows them beside it in a wide one.
 */
export function QuoteList({
  answer: { language, sources, grounds, process },
  heading: Heading,
  isFoldable,
}: {
  answer: Answer;
  /** One level under the question. */
  heading: "h3" | "h4";
  isFoldable: boolean;
}) {
  const { numberOf, idOf, order, isOpen, toggle, marked, back } = useQuotes();
  const listId = useId();
  if (sources.length === 0) return null;
  const heading = `${uiText.sources_heading[language]}: ${sources.length}`;
  return (
    <section className={isFoldable ? "quotes foldable" : "quotes"} lang={language}>
      <Heading className="quotes-heading">{heading}</Heading>
      {isFoldable ? (
        <Heading className="quotes-fold">
          <button type="button" aria-expanded={isOpen} aria-controls={listId} onClick={toggle}>
            {heading}
            <Icon name="chevron" size={18} />
          </button>
        </Heading>
      ) : null}
      <ul id={listId} className={isOpen ? "open" : undefined}>
        {order.map((source) => {
          const { title, quote } = sources[source];
          const isMarked = source === marked;
          return (
            <li key={source} id={idOf(source)} tabIndex={-1} className={isMarked ? "marked" : undefined}>
              {/* An answer stored before its grounds were kept, or by the process mode, has no numbers in its text. */}
              {grounds === null || process !== null ? null : <span className="number">{numberOf(source)}</span>}
              <div>
                {/* The approved text is Polish, whatever the language of the answer. */}
                <p lang="pl">„{quote}”</p>
                <p className="quote-title" lang="pl">
                  {title}
                </p>
                {isMarked ? (
                  <button type="button" className="small-link" onClick={back}>
                    {uiText.back_to_answer[language]}
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
