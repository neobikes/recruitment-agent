import type { ReactNode } from "react";
import type { Language } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";

export function NewTabLink({
  href,
  language,
  className,
  onClick,
  children,
}: {
  href: string;
  language: Language;
  className?: string;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <a className={className} href={href} onClick={onClick} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="visually-hidden"> {uiText.new_tab[language]}</span>
    </a>
  );
}
