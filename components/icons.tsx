import type { ComponentProps } from "react";

// The icons of the chat, each one path drawn with the colour of the text around it. Every icon that stands without a word
// has its name in `IconButton`, or in an `aria-label` and a `data-tip` of its own.

export const PATHS = {
  new: "M12 5v14M5 12h14",
  document: "M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5",
  check: "M4 12.5l5 5L20 6.5",
  mail: "M4 6h16v12H4zM4 7l8 6 8-6",
  code: "M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5.5l-3 13",
  shield: "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z",
  note: "M4 7l1.5 1.5L8 6M4 13l1.5 1.5L8 12M4 19l1.5 1.5L8 18M12 7h8M12 13h8M12 19h8",
  quote: "M5 17c2.5-1 4-3 4-6V7H4v5h3c0 1.8-.7 3-2 3.8zM15 17c2.5-1 4-3 4-6V7h-5v5h3c0 1.8-.7 3-2 3.8z",
  listen: "M8 5l11 7-11 7z",
  pause: "M8.5 5.5v13M15.5 5.5v13",
  stop: "M7 7h10v10H7z",
  good: "M7.5 11 11 3.5c1.6 0 2.8 1.2 2.8 2.8L13.3 10H18.5a2 2 0 0 1 2 2.3l-1.1 6A2 2 0 0 1 17.4 20H7.5ZM3.5 11h4v9h-4Z",
  bad: "M7.5 13 11 20.5c1.6 0 2.8-1.2 2.8-2.8L13.3 14H18.5a2 2 0 0 0 2-2.3l-1.1-6A2 2 0 0 0 17.4 4H7.5ZM3.5 13h4V4h-4Z",
  copy: "M9 9h11v11H9zM6 15H4V4h11v2",
  concise: "M4 9h16M4 15h9",
  mind: "M9 4h6l-1 6 3 3v2H7v-2l3-3zM12 15v6",
  microphone:
    "M12 3.5a3 3 0 0 0-3 3V11a3 3 0 0 0 6 0V6.5a3 3 0 0 0-3-3ZM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v3M8.5 20.5h7",
  out: "M8 16l9-9M10 7h7v7",
  back: "M20 12H5M11 6l-6 6 6 6",
  forward: "M4 12h15M13 6l6 6-6 6",
  chevron: "M6 9l6 6 6-6",
  snow: "M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.6 4.6 12 7l2.4-2.4M9.6 19.4 12 17l2.4 2.4M4 10.9l3.3-.9-.9-3.3M20 13.1l-3.3.9.9 3.3M4 13.1l3.3.9-.9 3.3M20 10.9l-3.3-.9.9-3.3",
  search: "M10.5 4.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12ZM15 15l5 5",
  bin: "M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10.5 11v5.5M13.5 11v5.5",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6L6 18",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** An icon that is pressed. `name` is both its name and its tooltip. */
export function IconButton({
  icon,
  name,
  className,
  ...button
}: Omit<ComponentProps<"button">, "type" | "children" | "aria-label" | "name"> & { icon: IconName; name: string }) {
  return (
    <button
      {...button}
      type="button"
      className={className === undefined ? "icon-button" : `icon-button ${className}`}
      aria-label={name}
      data-tip={name}
    >
      <Icon name={icon} />
    </button>
  );
}
