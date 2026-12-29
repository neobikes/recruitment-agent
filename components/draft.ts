import { type Dispatch, type RefObject, type SetStateAction, useEffect, useRef, useState } from "react";

// The text of the field. The browser's tab keeps it from one page to the next, so that a question half typed goes along to
// another conversation and comes back with a reload.

const STORAGE_KEY = "agent2_draft";

export function useDraft(
  field: RefObject<HTMLTextAreaElement | null>,
): [string, Dispatch<SetStateAction<string>>] {
  const [input, setInput] = useState("");
  const latest = useRef(input);
  useEffect(() => {
    latest.current = input;
  }, [input]);

  useEffect(() => {
    const kept = sessionStorage.getItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    // What was typed before the scripts of the page ran stands in the field alone, and the next render would wipe it. After
    // „back” it may as well be a question already sent, which Safari puts there in spite of `autoComplete`.
    const [load] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    const typed = load?.type === "back_forward" ? "" : (field.current?.value ?? "");
    const text = typed === "" ? kept : typed;
    if (text !== null) setInput((current) => (current === "" ? text : current));
    const keep = () => {
      if (latest.current === "") sessionStorage.removeItem(STORAGE_KEY);
      else sessionStorage.setItem(STORAGE_KEY, latest.current);
    };
    window.addEventListener("pagehide", keep);
    return () => window.removeEventListener("pagehide", keep);
  }, [field]);

  return [input, setInput];
}
