import { type RefObject, useEffect, useLayoutEffect } from "react";

// A field as high as its text. The stylesheet does it with `field-sizing`; this does it for a browser that does not know that.

function isGrownByStyles(): boolean {
  return CSS.supports("field-sizing", "content");
}

/**
 * Measured on a copy beside the field, out of the flow: a field that shrinks for the measuring would move the scroll of what
 * stands around it.
 */
function fit(field: HTMLTextAreaElement) {
  const { width } = field.getBoundingClientRect();
  // Hidden, it has no lines to measure.
  if (width === 0) return;
  const copy = field.cloneNode() as HTMLTextAreaElement;
  copy.value = field.value;
  Object.assign(copy.style, {
    position: "absolute",
    visibility: "hidden",
    width: `${width}px`,
    height: "auto",
    // A scrollbar in the copy would narrow its lines.
    overflow: "hidden",
  });
  field.after(copy);
  const border = copy.offsetHeight - copy.clientHeight;
  const height = copy.scrollHeight + border;
  copy.remove();
  field.style.height = `${height}px`;
}

/** Keeps the height of `field` to its text, `value`. The field has to come and go with the component that calls this. */
export function useGrowing(field: RefObject<HTMLTextAreaElement | null>, value: string) {
  useLayoutEffect(() => {
    if (field.current !== null && !isGrownByStyles()) fit(field.current);
  }, [field, value]);

  // A new width wraps the text anew. A field that comes back from `hidden` has one too.
  useEffect(() => {
    const element = field.current;
    if (element === null || isGrownByStyles()) return;
    let width = element.offsetWidth;
    const observer = new ResizeObserver(() => {
      if (element.offsetWidth === width) return;
      width = element.offsetWidth;
      fit(element);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [field]);
}
