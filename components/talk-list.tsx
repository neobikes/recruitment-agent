import { useId } from "react";
import { formatDay, formatMoment } from "../lib/format.ts";
import { spokenIn } from "../lib/language.ts";
import { talkAddress } from "../lib/talk.ts";
import type { Language, Talk } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { Icon } from "./icons.tsx";

/**
 * The browser's own conversations, a link each, under a heading that folds them. While `busy` none is a link: the answer
 * on its way belongs to this page.
 */
export function TalkList({
  talks,
  currentId,
  busy,
  isShown,
  onToggle,
  onLeave,
  language,
}: {
  talks: readonly Talk[];
  currentId: string | null;
  busy: boolean;
  isShown: boolean;
  onToggle: () => void;
  /** Runs before the page is left for a conversation. */
  onLeave: () => void;
  language: Language;
}) {
  const headingId = useId();
  if (talks.length === 0) return null;
  return (
    <section className="talks" aria-labelledby={headingId}>
      <h2 id={headingId}>
        <button type="button" className="talks-fold" aria-expanded={isShown} onClick={onToggle}>
          {uiText.talks[language]}
          <Icon name="chevron" size={18} />
        </button>
      </h2>
      {isShown ? (
        <>
          <p>{uiText.talks_where[language]}</p>
          <ul>
            {talks.map(({ id, title, at }) => (
              <li key={id}>
                <a
                  {...(busy ? { role: "link", "aria-disabled": true } : { href: talkAddress(id) })}
                  aria-current={id === currentId ? "page" : undefined}
                  data-tip={formatMoment(at, language)}
                  onClick={onLeave}
                >
                  <span className="talk-title" lang={spokenIn(title)}>
                    {title}
                  </span>
                  <span className="talk-time">{formatDay(at, language)}</span>
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
