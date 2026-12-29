"use client";

import { useEffect, useState } from "react";

// One bubble for the page. It shows the `data-tip` of the control under a mouse or reached with Tab, and says for a while
// what a touch, which gets no tooltip, has changed. The stylesheet places it beside its anchor.

const SHOW_AFTER_MS = 500;
const SAY_FOR_MS = 5000;

declare global {
  interface HTMLElement {
    /** `source` is the anchor; the DOM types of this TypeScript do not know it yet. */
    showPopover(options?: { source?: HTMLElement }): void;
  }
}

type Shown = "hovered" | "focused" | "said";

function tippedAt(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>("[data-tip]") : null;
}

function createTip() {
  let bubble: HTMLElement | null = null;
  let shown: Shown | null = null;
  let hovered: HTMLElement | null = null;
  /** Whether the last key or press was Tab: a focus that the page moves by itself opens nothing. */
  let isTabbing = false;
  let opening: ReturnType<typeof setTimeout> | undefined;
  let ending: ReturnType<typeof setTimeout> | undefined;

  function hide() {
    clearTimeout(opening);
    clearTimeout(ending);
    if (shown === null) return;
    shown = null;
    bubble?.hidePopover();
  }

  function show(anchor: HTMLElement, text: string, how: Shown) {
    hide();
    if (bubble === null) return;
    bubble.textContent = text;
    bubble.showPopover({ source: anchor });
    shown = how;
  }

  /** What is said stays for its time. */
  function hideTip() {
    clearTimeout(opening);
    if (shown !== "said") hide();
  }

  function hover(target: HTMLElement | null) {
    if (target === hovered) return;
    hovered = target;
    clearTimeout(opening);
    if (shown === "hovered") hide();
    if (target === null) return;
    opening = setTimeout(() => {
      const { tip } = target.dataset;
      if (shown !== "said" && target.isConnected && tip !== undefined) show(target, tip, "hovered");
    }, SHOW_AFTER_MS);
  }

  return {
    place(element: HTMLElement | null) {
      bubble = element;
    },
    /** Says `text` over `anchor` for a while. */
    say(anchor: HTMLElement, text: string) {
      show(anchor, text, "said");
      ending = setTimeout(hide, SAY_FOR_MS);
    },
    /** Listens to the page; returns what ends it. */
    follow(): () => void {
      const listening = new AbortController();
      const capture = { signal: listening.signal, capture: true };
      document.addEventListener(
        "pointerover",
        ({ pointerType, target }) => {
          if (pointerType === "mouse") hover(tippedAt(target));
        },
        capture,
      );
      document.documentElement.addEventListener("pointerleave", () => hover(null), { signal: listening.signal });
      document.addEventListener(
        "pointerdown",
        () => {
          isTabbing = false;
          hideTip();
        },
        capture,
      );
      // A press with the keyboard has no pointer.
      document.addEventListener("click", hideTip, capture);
      document.addEventListener(
        "keydown",
        ({ key }) => {
          isTabbing = key === "Tab";
          if (key === "Escape") hide();
        },
        capture,
      );
      document.addEventListener(
        "focusin",
        ({ target }) => {
          const tipped = isTabbing ? tippedAt(target) : null;
          if (tipped?.dataset.tip !== undefined) show(tipped, tipped.dataset.tip, "focused");
        },
        capture,
      );
      document.addEventListener(
        "focusout",
        () => {
          if (shown === "focused") hide();
        },
        capture,
      );
      // Not one that Tab opened: the focus itself may have scrolled its control into view.
      document.addEventListener(
        "scroll",
        () => {
          if (shown === "hovered") hide();
        },
        capture,
      );
      return () => {
        listening.abort();
        hide();
      };
    },
  };
}

export type Tip = ReturnType<typeof createTip>;

export function useTip(): Tip {
  const [tip] = useState(createTip);
  useEffect(() => tip.follow(), [tip]);
  return tip;
}

/** Hidden from a screen reader: every control with a tooltip has a name, and says its own state. */
export function TipBubble({ tip }: { tip: Tip }) {
  return <div ref={tip.place} className="tip" popover="manual" aria-hidden="true" />;
}
