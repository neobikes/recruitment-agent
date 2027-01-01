"use client";

import { useEffect, useEffectEvent } from "react";

// One rule for Escape on the whole page: it closes the thing opened last, and only that one.

interface OpenThing {
  close: () => void;
  inside: () => Element | null;
}

/** In the order in which they were opened. */
const openThings: OpenThing[] = [];

function keyDown(event: KeyboardEvent) {
  if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
  // A dialog that opens over another one stands after it in the document.
  const dialog = [...document.querySelectorAll("dialog:modal")].at(-1);
  const last = openThings.findLast(({ inside }) => dialog === undefined || dialog.contains(inside()));
  // With nothing open in the dialog the browser closes the dialog itself.
  if (last === undefined) return;
  event.preventDefault();
  last.close();
}

function add(thing: OpenThing) {
  if (openThings.length === 0) document.addEventListener("keydown", keyDown);
  openThings.push(thing);
}

function remove(thing: OpenThing) {
  openThings.splice(openThings.indexOf(thing), 1);
  if (openThings.length === 0) document.removeEventListener("keydown", keyDown);
}

/**
 * Whether the focus goes away with `element`, or is nowhere: only then what closes it moves the focus. A visitor who types
 * elsewhere keeps the caret.
 */
export function losesFocusWith(element: Element | null | undefined): boolean {
  const focused = document.activeElement;
  return focused === null || focused === document.body || element?.contains(focused) === true;
}

/**
 * Calls `close` on Escape while `isOpen`, unless something opened later takes the key. `inside` gives the element of the
 * thing: under a modal dialog the key is not for it. A `close` that does nothing still takes the key.
 */
export function useEscape(isOpen: boolean, close: () => void, inside: () => Element | null) {
  const closeNow = useEffectEvent(close);
  const insideNow = useEffectEvent(inside);
  useEffect(() => {
    if (!isOpen) return;
    const thing: OpenThing = { close: () => closeNow(), inside: () => insideNow() };
    add(thing);
    return () => remove(thing);
  }, [isOpen]);
}
