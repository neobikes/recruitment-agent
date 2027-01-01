import { type MouseEvent, useId } from "react";
import { formatDay, formatMoment } from "../lib/format.ts";
import { spokenIn } from "../lib/language.ts";
import type { FoundTalk } from "../lib/search.ts";
import { talkAddress } from "../lib/talk.ts";
import type { Language, Talk } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { type Hit, keepQuery, turnId } from "./found.ts";
import { Icon, IconButton } from "./icons.tsx";

/** The search in the list. */
export interface TalkSearch {
  /** Null while the search is closed. */
  query: string | null;
  onType: (query: string) => void;
  onOpen: () => void;
  onClose: () => void;
}

/** The class names by which the menu finds what takes the focus. */
export const SEARCH_BUTTON = "search-button";
export const SEARCH_FIELD = "search-field";

/** A press that opens the link where the page stands, and not in a new tab or window. */
function isPlain({ button, ctrlKey, metaKey, shiftKey, altKey }: MouseEvent): boolean {
  return button === 0 && !(ctrlKey || metaKey || shiftKey || altKey);
}

/** What the search has found, for a screen reader too; nothing while no word is typed. */
function foundLine(found: readonly FoundTalk[], query: string, language: Language): string | null {
  if (found.length === 0) return uiText.search.none[language].replace("{q}", () => query.trim());
  if (found.some(({ place }) => place === null)) return null;
  return uiText.search.found[language].replace("{n}", () => String(found.length));
}

function SearchField({
  found,
  search,
  query,
  language,
}: {
  found: readonly FoundTalk[];
  search: TalkSearch;
  query: string;
  language: Language;
}) {
  return (
    <>
      <div className={SEARCH_FIELD}>
        <input
          type="text"
          enterKeyHint="search"
          autoComplete="off"
          aria-label={uiText.search.label[language]}
          placeholder={uiText.search.placeholder[language]}
          value={query}
          onChange={(event) => search.onType(event.target.value)}
        />
        <IconButton icon="close" name={uiText.close[language]} onClick={search.onClose} />
      </div>
      <p role="status">{foundLine(found, query, language)}</p>
    </>
  );
}

/**
 * The browser's own conversations, a link and a bin each, under a heading that folds them. While `busy` none is a link and
 * none can be deleted: the answer on its way belongs to this page.
 */
export function TalkList({
  found,
  search,
  currentId,
  busy,
  isShown,
  onToggle,
  onLeave,
  onShowHit,
  onDelete,
  language,
}: {
  /** The conversations of the search; all of them while nothing is searched. */
  found: readonly FoundTalk[];
  /** Null where there is too little to search in. */
  search: TalkSearch | null;
  currentId: string | null;
  busy: boolean;
  isShown: boolean;
  onToggle: () => void;
  /** Runs before the page is left for a conversation. */
  onLeave: () => void;
  /** Goes to a hit in the conversation that is open. */
  onShowHit: (hit: Hit) => void;
  /** Asks whether the conversation is to be deleted; `bin` is the button that was pressed. */
  onDelete: (talk: Talk, bin: HTMLButtonElement) => void;
  language: Language;
}) {
  const headingId = useId();
  const query = search?.query ?? null;

  function press(event: MouseEvent, { talk: { id }, place }: FoundTalk) {
    if (query !== null && place !== null) {
      if (id === currentId && isPlain(event)) {
        event.preventDefault();
        onShowHit({ query, place });
        return;
      }
      keepQuery(query);
    }
    onLeave();
  }

  return (
    <section className="talks" aria-labelledby={headingId}>
      <div className="talks-head">
        <h2 id={headingId}>
          <button type="button" className="talks-fold" aria-expanded={isShown} onClick={onToggle}>
            {uiText.talks[language]}
            <Icon name="chevron" size={18} />
          </button>
        </h2>
        {search === null ? null : (
          <IconButton
            icon="search"
            name={`${uiText.search.label[language]} (Ctrl+K)`}
            className={SEARCH_BUTTON}
            aria-expanded={query !== null}
            onClick={query === null ? search.onOpen : search.onClose}
          />
        )}
      </div>
      {isShown ? (
        <>
          {search === null || query === null ? (
            <p>{uiText.talks_where[language]}</p>
          ) : (
            <SearchField found={found} search={search} query={query} language={language} />
          )}
          <ul>
            {found.map((each) => {
              const { talk, place, snippet } = each;
              const { id, title, at } = talk;
              const address = place === null ? talkAddress(id) : `${talkAddress(id)}#${turnId(place)}`;
              return (
                <li key={id} data-tip={formatMoment(at, language)}>
                  <a
                    {...(busy
                      ? { role: "link", "aria-disabled": true }
                      : { href: address, onClick: (event: MouseEvent) => press(event, each) })}
                    aria-current={id === currentId ? "page" : undefined}
                  >
                    <span className="talk-title" lang={spokenIn(title)}>
                      {title}
                    </span>
                    <span className="talk-time">{formatDay(at, language)}</span>
                    {snippet === null ? null : (
                      <span className="talk-snippet">
                        {uiText.search[snippet.from][language]} <span lang={spokenIn(snippet.text)}>{snippet.text}</span>
                      </span>
                    )}
                  </a>
                  <IconButton
                    icon="bin"
                    name={uiText.deletion.button[language].replace("{title}", () => title)}
                    disabled={busy}
                    onClick={({ currentTarget }) => onDelete(talk, currentTarget)}
                  />
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </section>
  );
}
