import type { Place } from "../lib/speech.ts";

// Shows in an answer what is read of it: a ground under the sentence, and along the facts a line down to it. No element is
// added to the answer. The stylesheet draws both, by the name below and by `data-read`.

const HIGHLIGHT = "reading";

/** The characters of a place, the numbers of quotes left out; null when the text is another, as after the browser translated it. */
function rangeOf(answer: HTMLElement, { part, start, end }: Place): Range | null {
  const paragraph = answer.querySelector(`[data-part="${part}"]`);
  if (paragraph === null) return null;
  const texts = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT, (text) =>
    text.parentElement?.closest(".number") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  );
  const range = document.createRange();
  let from = 0;
  let hasStart = false;
  while (texts.nextNode() !== null) {
    const text = texts.currentNode as Text;
    const until = from + text.length;
    if (!hasStart && start < until) {
      range.setStart(text, start - from);
      hasStart = true;
    }
    if (hasStart && end <= until) {
      range.setEnd(text, end - from);
      return range;
    }
    from = until;
  }
  return null;
}

/** How far down the facts are read: to the end of the first line of the sentence, none before them and all of them after. */
function depthIn(facts: HTMLElement, sentence: Range): string {
  if (!facts.contains(sentence.startContainer)) {
    const isBefore = facts.compareDocumentPosition(sentence.startContainer) & Node.DOCUMENT_POSITION_PRECEDING;
    return isBefore ? "0px" : "100%";
  }
  const line = [...sentence.getClientRects()].find(({ width }) => width > 0);
  return line === undefined ? "0px" : `${line.bottom - facts.getBoundingClientRect().top}px`;
}

/** The mark in one answer. */
export function markIn(answer: HTMLElement) {
  const facts = answer.querySelector<HTMLElement>(".facts");
  let ranges: Range[] = [];

  function drawLine() {
    const sentence = ranges.at(-1);
    if (facts === null || sentence === undefined) return;
    facts.style.setProperty("--read", depthIn(facts, sentence));
    facts.dataset.read = "";
  }
  // The sentence moves with its text by itself, the line does not.
  const resizing = new ResizeObserver(drawLine);
  if (facts !== null) resizing.observe(facts);

  return {
    /** Marks these places and no other; again after every render, which may have made the text anew. */
    show(places: readonly Place[]) {
      ranges = places.map((place) => rangeOf(answer, place)).filter((range) => range !== null);
      // Browsers of before 2025 may have none: there the line alone shows the place.
      if ("highlights" in CSS) CSS.highlights.set(HIGHLIGHT, new Highlight(...ranges));
      drawLine();
    },
    end() {
      resizing.disconnect();
      if ("highlights" in CSS) CSS.highlights.delete(HIGHLIGHT);
      if (facts === null) return;
      delete facts.dataset.read;
      facts.style.removeProperty("--read");
    },
  };
}
