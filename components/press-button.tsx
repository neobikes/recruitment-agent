"use client";

import { useRef, type ComponentProps } from "react";

/**
 * A button that tells how it was pressed. Most go away then, so the focus has to move on: `onPress` is told whether the
 * field may take it. It may after the keyboard, a mouse, or a click with no press whose own pointer type is empty, as a screen reader in
 * Firefox makes. After a touch or a pen it may not, for a focus there opens the on-screen keyboard over the answer. The
 * press decides, not the click's own type, which iOS reports as "mouse" for a tap (WebKit bug 282988).
 */
export function PressButton({
  onPress,
  ...button
}: Omit<ComponentProps<"button">, "type" | "onClick" | "onPointerDown"> & {
  onPress: (focusField: boolean) => void;
}) {
  const pointer = useRef<string | null>(null);
  return (
    <button
      {...button}
      type="button"
      onPointerDown={(event) => {
        pointer.current = event.pointerType;
      }}
      onClick={(event) => {
        const click = event.nativeEvent;
        const focusField =
          event.detail === 0 ||
          pointer.current === "mouse" ||
          (pointer.current === null && click instanceof PointerEvent && click.pointerType === "");
        pointer.current = null;
        onPress(focusField);
      }}
    />
  );
}
