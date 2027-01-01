"use client";

import { createContext, type ReactNode, useContext, useId, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { quoteOrder } from "../lib/quotes.ts";
import type { Answer, AnswerTexts, Language, Source } from "../lib/types.ts";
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
  /** Whether a long quote shows all its lines. */
  isWhole: (source: number) => boolean;
  toggleWhole: (source: number) => void;
  /** The quote whose number was pressed. */
  marked: number | null;
  /** Shows the whole quote of a number that was pressed in `place`, and gives it the focus. */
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
  const [whole, setWhole] = useState<ReadonlySet<number>>(new Set());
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
    isWhole: (source) => whole.has(source),
    toggleWhole: (source) =>
      setWhole((before) => {
        const after = new Set(before);
        if (!after.delete(source)) after.add(source);
        return after;
      }),
    marked: pressed?.source ?? null,
    show(place, source) {
      flushSync(() => {
        setChosen(true);
        setPressed({ place, source });
        setWhole((before) => new Set(before).add(source));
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

// What stands in one `.glued` never wraps, so it has to fit in the narrowest window. Lengths are in characters.
const GLUED_MAX_CHARS = 32;
const NUMBER_CHARS = 3.5;
/** A longer last word may wrap, and only its end is kept with the numbers. */
const WHOLE_WORD_MAX_CHARS = 24;
const WORD_END_CHARS = 8;

/** The end of the last word that is kept with the numbers after it. */
function keptEnd(text: string): string {
  const word = [...(/\S*$/.exec(text)?.[0] ?? "")];
  return (word.length > WHOLE_WORD_MAX_CHARS ? word.slice(-WORD_END_CHARS) : word).join("");
}

/** How many of `count` numbers stand with the end of the last word: all, or as many as fit while two or more are left. */
function countBeside(end: string, count: number): number {
  const fitting = Math.floor((GLUED_MAX_CHARS - [...end].length) / NUMBER_CHARS);
  return count <= fitting ? count : Math.min(fitting, count - 2);
}

/** A part of an answer and the numbers of its quotes after it, none ever alone in a line. */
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
  const numbers = [...sources]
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
  if (numbers.length === 0) return text;
  // At its end only: the mark of what is read aloud counts the characters from the start.
  const said = text.trimEnd();
  const end = keptEnd(said);
  const beside = countBeside(end, numbers.length);
  return (
    <>
      {said.slice(0, said.length - end.length)}
      <span className="glued">
        {end}
        {numbers.slice(0, beside)}
      </span>
      {beside === numbers.length ? null : <span className="glued">{numbers.slice(beside)}</span>}
    </>
  );
}

/** A longer quote is cut to the lines that the stylesheet gives `.cut`. */
const SHORT_QUOTE_MAX_CHARS = 200;

/** Whether the text of `element` has more lines than a cut one shows, whether or not it is cut now. */
function isOverCut(element: HTMLElement): boolean {
  const { lineHeight, webkitLineClamp } = getComputedStyle(element);
  return element.scrollHeight > (Number(webkitLineClamp) + 0.5) * Number.parseFloat(lineHeight);
}

/**
 * A quote, a long one cut until the visitor asks for the whole; under a translated one stands whose it is, and a press shows
 * the approved Polish line.
 */
function QuoteText({
  source: { quote, original },
  texts,
  language,
  isWhole,
  onToggle,
}: {
  source: Source;
  texts: Pick<AnswerTexts, "translated">;
  /** Of the answer. */
  language: Language;
  isWhole: boolean;
  onToggle: () => void;
}) {
  const quoteRef = useRef<HTMLSpanElement>(null);
  const [canFold, setCanFold] = useState(false);
  const { isOpen } = useQuotes();
  const isLong = [...quote].length > SHORT_QUOTE_MAX_CHARS;

  // In a wide row a long quote may fit in the lines it has, and then there is nothing to fold. Measured at once when the list
  // unfolds, so that the button stands there before the page scrolls to the quote.
  useLayoutEffect(() => {
    const element = quoteRef.current;
    if (element === null || !isLong) return;
    const measure = () => setCanFold(isOverCut(element));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [isLong, isOpen]);

  const isTranslated = original !== undefined;
  const shown = (
    <span ref={quoteRef} lang={isTranslated ? "en" : "pl"} className={isLong && !isWhole ? "said cut" : "said"}>
      {isTranslated ? `“${quote}”` : `„${quote}”`}
    </span>
  );
  return (
    <>
      {isTranslated ? (
        <details className="translated">
          <summary>
            {shown}
            <span className="aside">
              {texts.translated.en}
              <Icon name="chevron" size={16} />
            </span>
          </summary>
          <p lang="pl">„{original}”</p>
        </details>
      ) : (
        <p>{shown}</p>
      )}
      {isLong && canFold ? (
        <button type="button" className="small-link" aria-expanded={isWhole} onClick={onToggle}>
          {uiText[isWhole ? "fold_quote" : "whole_quote"][language]}
        </button>
      ) : null}
    </>
  );
}

/**
 * The quotes an answer rests on. Where `isFoldable`, the stylesheet folds them under the answer in a narrow row, behind a
 * button in the place of the heading, and shows them beside it in a wide one.
 */
export function QuoteList({
  answer: { language, sources, grounds, process },
  texts,
  heading: Heading,
  isFoldable,
}: {
  answer: Answer;
  texts: Pick<AnswerTexts, "translated">;
  /** One level under the question. */
  heading: "h3" | "h4";
  isFoldable: boolean;
}) {
  const { numberOf, idOf, order, isOpen, toggle, isWhole, toggleWhole, marked, back } = useQuotes();
  const listId = useId();
  if (sources.length === 0) return null;
  // An English answer stored before the text had an English quotes the Polish.
  const isTranslated = sources.some(({ original }) => original !== undefined);
  const heading = `${uiText[isTranslated ? "translated_heading" : "sources_heading"][language]}: ${sources.length}`;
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
          const { title } = sources[source];
          const isMarked = source === marked;
          return (
            <li key={source} id={idOf(source)} tabIndex={-1} className={isMarked ? "marked" : undefined}>
              {/* An answer stored before its grounds were kept, or by the process mode, has no numbers in its text. */}
              {grounds === null || process !== null ? null : <span className="number">{numberOf(source)}</span>}
              <div>
                <QuoteText
                  source={sources[source]}
                  texts={texts}
                  language={language}
                  isWhole={isWhole(source)}
                  onToggle={() => toggleWhole(source)}
                />
                <p className="quote-title" lang={isTranslated ? "en" : "pl"}>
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
