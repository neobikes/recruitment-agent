import type { ReactNode } from "react";
import { Icon } from "./icons.tsx";

/** A link to the page before or after this one, with its arrow drawn: the font of the pages has none. */
export function ArrowLink({
  to,
  href,
  className,
  children,
}: {
  to: "back" | "forward";
  href: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a className={className === undefined ? "tall-link" : `tall-link ${className}`} href={href}>
      {to === "back" ? <Icon name="back" size={18} /> : null}
      {children}
      {to === "forward" ? <Icon name="forward" size={18} /> : null}
    </a>
  );
}
