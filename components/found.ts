"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { matchesIn } from "../lib/search.ts";

// The hit of a search that a conversation opens at: the page stands at its turn, and the words are marked there. The place
// comes in the address, after the `#`. The words come through the browser's tab, so that no address ever holds them. No
// element is added to the page: the stylesheet draws the mark, by the name below.

const STORAGE_KEY = "agent2_found";
const HIGHLIGHT = "found";

export interface Hit {
  query: string;
  /** Of the turn in its conversation. */
  place: number;
}

/** The id of a turn of the open conversation, and what stands after the `#` in an address that opens at it. */
export function turnId(place: number): string {
  return `t${place}`;
}

/** Keeps the words for the conversation that opens next. */
export function keepQuery(query: string) {
  sessionStorage.setItem(STORAGE_KEY, query);
}

/** The hit that the page was opened at; a new tab has no words of it. */
function hitOfAddress(): Hit | null {
  const query = sessionStorage.getItem(STORAGE_KEY) ?? "";
  sessionStorage.removeItem(STORAGE_KEY);
  const place = /^#t(\d+)$/.exec(window.location.hash)?.[1];
  return place === undefined ? null : { query, place: Number(place) };
}

/** The words of `query` in one element, the numbers of quotes left out. */
function rangesIn(element: Element, query: string): Range[] {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, (text) =>
    text.parentElement?.closest(".number") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  );
  const texts: { node: Text; from: number }[] = [];
  let whole = "";
  while (walker.nextNode() !== null) {
    const node = walker.currentNode as Text;
    texts.push({ node, from: whole.length });
    whole += node.data;
  }
  return matchesIn(whole, query).flatMap(({ start, end }) => {
    const first = texts.findLast(({ from }) => from <= start);
    const last = texts.findLast(({ from }) => from < end);
    if (first === undefined || last === undefined) return [];
    const range = document.createRange();
    range.setStart(first.node, start - first.from);
    range.setEnd(last.node, end - last.from);
    return [range];
  });
}

function createFound() {
  let isAddressRead = false;
  let opened: Hit | null = null;
  /** The hit whose words are marked now. */
  let marked: Hit | null = null;

  function mark() {
    // A browser without highlights only scrolls.
    if (!("highlights" in CSS)) return;
    const turn = marked === null ? null : document.getElementById(turnId(marked.place));
    if (marked === null || turn === null) {
      CSS.highlights.delete(HIGHLIGHT);
      return;
    }
    const { query } = marked;
    const ranges = [...turn.querySelectorAll(".question, .answer [data-part]")].flatMap((each) => rangesIn(each, query));
    CSS.highlights.set(HIGHLIGHT, new Highlight(...ranges));
  }

  /** Goes to the turn of `hit` and marks the words there; false when the page has no such turn. */
  function show(hit: Hit): boolean {
    const turn = document.getElementById(turnId(hit.place));
    if (turn === null) return false;
    turn.scrollIntoView({ block: "start" });
    marked = hit;
    mark();
    return true;
  }

  return {
    mark,
    show,
    /** Once, though React runs an effect twice in development. */
    readAddress() {
      if (isAddressRead) return;
      isAddressRead = true;
      opened = hitOfAddress();
    },
    /** Shows the hit the page was opened at and takes it off the address; false when there is none. */
    showOpened(): boolean {
      if (opened === null) return false;
      const { pathname, search } = window.location;
      window.history.replaceState(null, "", `${pathname}${search}`);
      return show(opened);
    },
    clear() {
      marked = null;
      mark();
    },
  };
}

export type Found = ReturnType<typeof createFound>;

/** The one hit of the page. Its mark ends when the page is left. */
export function useFound(): Found {
  const [found] = useState(createFound);
  useEffect(() => {
    found.readAddress();
    window.addEventListener("pagehide", found.clear);
    return () => window.removeEventListener("pagehide", found.clear);
  }, [found]);
  // After every render: one that hides the numbers makes the text anew.
  useLayoutEffect(found.mark);
  return found;
}
