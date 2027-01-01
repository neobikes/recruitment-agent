import { useCallback, useState, type RefCallback } from "react";
import type { Language } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { Icon, PATHS } from "./icons.tsx";

// The snow of an empty chat, only to be looked at, and its switch. The snow fills the space that the greeting leaves
// under it and falls without an end: each layer is twice as high as the space and holds its flakes twice, one half under
// the other, and the stylesheet slides it down by one half in a loop.

/**
 * How many flakes one half of a layer holds, and the smallest and the largest radius among them in pixels. The nearest
 * layer first: its flakes are drawn in lines, the others are dots. A small space hides every third of the nearest, so their
 * count is a multiple of 3: the same ones go from both halves, and the loop has no seam.
 */
const LAYERS = [
  { name: "near", count: 15, smallest: 7, largest: 13 },
  { name: "middle", count: 28, smallest: 1.2, largest: 2.8 },
  { name: "far", count: 40, smallest: 1.2, largest: 2.8 },
];

let seed = 11;

/** From 0 to 1, the same in the same order at every load, so that each flake has its fixed place. */
function fixedNumber(): number {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
}

/** Places in percent of a layer. One flake in each of `count` equal bands of the upper half: no gaps and no clouds. */
const SNOW = LAYERS.map(({ name, count, smallest, largest }) => ({
  name,
  flakes: Array.from({ length: count }, (_, band) => ({
    x: fixedNumber() * 100,
    y: ((band + fixedNumber()) / count) * 50,
    radius: smallest + fixedNumber() * (largest - smallest),
  })),
}));

/** In pixels: in a lower space a few flakes would be no snow. */
const ROOM_MIN_HEIGHT = 88;

/** Whether the space of the snow is high enough for it, and the ref of that space. Until it has been measured it is not. */
export function useSnowRoom(): [boolean, RefCallback<HTMLElement>] {
  const [hasRoom, setHasRoom] = useState(false);
  const space = useCallback((element: HTMLElement | null) => {
    if (element === null) return;
    const observer = new ResizeObserver(() => setHasRoom(element.clientHeight >= ROOM_MIN_HEIGHT));
    observer.observe(element);
    return () => {
      observer.disconnect();
      setHasRoom(false);
    };
  }, []);
  return [hasRoom, space];
}

/** The space stands without the snow too: its height says whether there is room for any. */
export function Winter({ isSnowing, space }: { isSnowing: boolean; space: RefCallback<HTMLElement> }) {
  return (
    <div ref={space} className="winter" aria-hidden="true">
      {(isSnowing ? SNOW : []).map(({ name, flakes }) => (
        <svg key={name} className={`snow snow-${name}`}>
          {[0, 50].map((half) =>
            flakes.map(({ x, y, radius }) =>
              name === "near" ? (
                <svg
                  key={`${half} ${y}`}
                  x={`${x}%`}
                  y={`${y + half}%`}
                  width={2 * radius}
                  height={2 * radius}
                  viewBox="0 0 24 24"
                >
                  <path d={PATHS.snow} />
                </svg>
              ) : (
                <circle key={`${half} ${y}`} cx={`${x}%`} cy={`${y + half}%`} r={radius} />
              ),
            ),
          )}
        </svg>
      ))}
    </div>
  );
}

/** Without room for snow it is hidden and keeps its place, so that the heading beside it does not move. */
export function SnowSwitch({
  isSnowing,
  hasRoom,
  onToggle,
  language,
}: {
  isSnowing: boolean;
  hasRoom: boolean;
  onToggle: () => void;
  language: Language;
}) {
  return (
    <button
      type="button"
      role="switch"
      className={hasRoom ? "icon-button snow-switch" : "icon-button snow-switch absent"}
      aria-label={uiText.snow[language]}
      aria-checked={isSnowing}
      data-tip={uiText[isSnowing ? "snow_off" : "snow_on"][language]}
      onClick={onToggle}
    >
      <Icon name="snow" />
    </button>
  );
}
