import type { Language } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { IconButton, PATHS } from "./icons.tsx";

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

export function Winter() {
  return (
    <div className="winter" aria-hidden="true">
      {SNOW.map(({ name, flakes }) => (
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

export function SnowSwitch({
  isSnowing,
  onToggle,
  language,
}: {
  isSnowing: boolean;
  onToggle: () => void;
  language: Language;
}) {
  return (
    <IconButton
      icon="snow"
      className="snow-switch"
      name={uiText[isSnowing ? "snow_off" : "snow_on"][language]}
      onClick={onToggle}
    />
  );
}
