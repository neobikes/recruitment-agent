"use client";

import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { searchTalks } from "../lib/search.ts";
import type { ChatTexts, EarlierVersion, Language, Photo, ProfileLink, Talk } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { DeleteTalkDialog } from "./delete-talk.tsx";
import { closeFromBackdrop, Dialog } from "./dialog.tsx";
import { losesFocusWith, useEscape } from "./escape.ts";
import type { Hit } from "./found.ts";
import { Icon, IconButton, type IconName } from "./icons.tsx";
import { LanguageButtons } from "./language-switch.tsx";
import { NewTabLink } from "./new-tab-link.tsx";
import { Portrait } from "./photo.tsx";
import { useShown } from "./shown-state.ts";
import { SEARCH_BUTTON, SEARCH_FIELD, TalkList } from "./talk-list.tsx";
import type { Tip } from "./tooltip.tsx";

// What stands beside the chat: a column on a wide screen, and on a narrow one a bar at the top whose button opens the same
// column as a drawer.

/** Where the stylesheet shows the column and takes the bar away. */
const WIDE = "(width >= 1024px)";
/** Fewer conversations need no search. */
const SEARCHED_FROM = 2;

export interface SidebarProps {
  texts: ChatTexts;
  photo: Photo;
  email: string;
  /** The profile's links that have a label for the menu. */
  menuLinks: readonly ProfileLink[];
}

function EarlierVersionList({ earlier, language }: { earlier: EarlierVersion; language: Language }) {
  return (
    <>
      <p>{earlier.lead[language]}</p>
      <ul>
        {earlier.changes[language].map((change) => (
          <li key={change}>{change}</li>
        ))}
      </ul>
      <p>
        <NewTabLink className="tall-link" href={earlier.url} language={language}>
          {earlier.link[language]}
        </NewTabLink>
      </p>
    </>
  );
}

/** Keeps Tab inside: a modal dialog alone lets it out to the browser's own bar once a round. */
function keepTabInside(event: KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== "Tab") return;
  // What the search hides cannot take the focus.
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>("a[href], button:not(:disabled), input")].filter(
    (item) => item.checkVisibility(),
  );
  const [from, to] = event.shiftKey ? [items.at(0), items.at(-1)] : [items.at(-1), items.at(0)];
  if (document.activeElement !== from) return;
  event.preventDefault();
  to?.focus();
}

/** A long list may hold the open conversation out of sight. */
function showCurrentTalk(column: HTMLElement | null) {
  column?.querySelector('.talks [aria-current="page"]')?.scrollIntoView({ block: "nearest" });
}

/** A button of the column whose page opens in a new tab, and which says so with its last icon. */
function NewTabButton({
  icon,
  href,
  language,
  onClick,
  children,
}: {
  icon: IconName;
  href: string;
  language: Language;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <NewTabLink className="outlined" href={href} language={language} onClick={onClick}>
      <Icon name={icon} />
      {children}
      <span className="out">
        <Icon name="out" size={18} />
      </span>
    </NewTabLink>
  );
}

/** What the two buttons of the open conversation do. */
export interface OpenConversation {
  areSourcesShown: boolean;
  onToggleSources: () => void;
  onOpenNote: () => void;
}

export function Sidebar({
  texts,
  photo,
  email,
  menuLinks,
  language,
  onChooseLanguage,
  busy,
  isEmpty,
  open,
  talks,
  currentId,
  onLeave,
  onShowHit,
  onDeleted,
  onNewConversation,
  tip,
}: SidebarProps & {
  language: Language;
  onChooseLanguage: (chosen: Language) => void;
  /** An answer or a rewrite is on its way: it belongs to this conversation, so no other can begin or open. */
  busy: boolean;
  /** Nothing has been asked yet, so a new conversation would change nothing. */
  isEmpty: boolean;
  /** Null before the conversation's first answer. */
  open: OpenConversation | null;
  talks: readonly Talk[];
  /** The conversation that is open; null for one that is not stored. */
  currentId: string | null;
  /** Runs before the page is left for another conversation. */
  onLeave: () => void;
  /** Goes to a hit of the search in the conversation that is open. */
  onShowHit: (hit: Hit) => void;
  /** Takes a conversation that the server has deleted off the page. */
  onDeleted: (id: string) => void;
  onNewConversation: () => void;
  tip: Tip;
}) {
  const column = useRef<HTMLElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  // One for every badge, beside the drawer: a dialog open inside a closed one would block the page and not be seen.
  const versionDialog = useRef<HTMLDialogElement>(null);
  // One for the column and the drawer, and beside the drawer for the same reason.
  const deleteDialog = useRef<HTMLDialogElement>(null);
  /** The conversation that the visitor is asked about; null while that dialog is closed. */
  const [asked, setAsked] = useState<Talk | null>(null);
  /** How many conversations have been deleted since the page opened. */
  const [deletions, setDeletions] = useState(0);
  const earlier = texts.earlier_version;
  // One for the column and the drawer.
  const [areTalksShown, toggleTalks] = useShown("talks");
  /** What is searched for in the list, in the column and the drawer alike; null while the search is closed. */
  const [query, setQuery] = useState<string | null>(null);
  const hasSearch = talks.length >= SEARCHED_FROM;
  if (query !== null && !(hasSearch && areTalksShown)) setQuery(null);
  const found = searchTalks(talks, query ?? "");

  // On a wide screen the column stands there, and a drawer left open would block the page. On a narrow one the column goes, and
  // a search open in it ends unseen.
  useEffect(() => {
    const wide = window.matchMedia(WIDE);
    const change = () => {
      if (wide.matches) drawer.current?.close();
      else setQuery(null);
    };
    wide.addEventListener("change", change);
    return () => wide.removeEventListener("change", change);
  }, []);

  // After a load, and each time the list is unfolded.
  useEffect(() => {
    showCurrentTalk(column.current);
    showCurrentTalk(drawer.current);
  }, [areTalksShown]);

  /** The list is drawn twice: the copy the visitor sees. */
  const shownCopy = () => (drawer.current?.open ? drawer.current : column.current);

  function openSearch() {
    if (!drawer.current?.open && !column.current?.checkVisibility()) drawer.current?.showModal();
    if (query === null) {
      flushSync(() => {
        if (!areTalksShown) toggleTalks();
        setQuery("");
      });
    }
    const field = shownCopy()?.querySelector<HTMLInputElement>(`.${SEARCH_FIELD} input`);
    field?.focus();
    field?.select();
    // In a low column the hits would stay below its edge.
    field?.closest(".talks")?.scrollIntoView({ block: "nearest" });
  }

  function closeSearch() {
    const copy = shownCopy();
    const losesFocus = losesFocusWith(copy?.querySelector(".talks"));
    setQuery(null);
    if (losesFocus) copy?.querySelector<HTMLElement>(`.${SEARCH_BUTTON}`)?.focus();
  }

  useEscape(query !== null, () => (query === "" ? closeSearch() : setQuery("")), shownCopy);

  const pressKey = useEffectEvent((event: globalThis.KeyboardEvent) => {
    const { key, ctrlKey, metaKey, shiftKey, altKey } = event;
    if (key.toLowerCase() !== "k" || ctrlKey === metaKey || shiftKey || altKey) return;
    if (event.isComposing || event.defaultPrevented || !hasSearch) return;
    if ([...document.querySelectorAll("dialog[open]")].some((dialog) => dialog !== drawer.current)) return;
    event.preventDefault();
    openSearch();
  });
  useEffect(() => {
    const press = (event: globalThis.KeyboardEvent) => pressKey(event);
    document.addEventListener("keydown", press);
    return () => document.removeEventListener("keydown", press);
  }, []);

  function askToDelete(talk: Talk, bin: HTMLButtonElement) {
    // Safari focuses no button on a click, and the dialog gives the focus back to what had it.
    bin.focus();
    flushSync(() => setAsked(talk));
    deleteDialog.current?.showModal();
  }

  /** The row goes, and the focus with it to the next one: the row that now stands in its place, or else the last. */
  function finishDeletion(id: string) {
    const place = found.findIndex(({ talk }) => talk.id === id);
    deleteDialog.current?.close();
    flushSync(() => {
      onDeleted(id);
      setDeletions((count) => count + 1);
    });
    const copy = shownCopy();
    const rows = [...(copy?.querySelectorAll<HTMLElement>(".talks li a") ?? [])];
    const target =
      rows[place] ??
      rows.at(-1) ??
      copy?.querySelector<HTMLElement>(`.${SEARCH_FIELD} input`) ??
      copy?.querySelector<HTMLElement>(".side-foot button");
    if (target === null || target === undefined) return;
    target.focus();
    // Beside the whole row, or it would cover the bin.
    tip.say(target.closest("li") ?? target, uiText.deletion.done[language]);
  }

  /** A search that is no longer seen ends, or it would take the next Escape and hide the menu when that opens again. */
  function endUnseenSearch() {
    if (!column.current?.checkVisibility()) setQuery(null);
  }

  /**
   * Safari focuses no button on a click, so there the browser would have nothing to give the focus back to. On a screen that
   * has become wide the button is hidden, and Tab goes on from the column. Neither may scroll a low window, whose whole page
   * scrolls.
   */
  function takeFocusBack() {
    const button = menuButton.current;
    const target = button?.checkVisibility() ? button : column.current;
    target?.focus({ preventScroll: true });
  }

  const badge =
    earlier === null ? null : (
      <button
        type="button"
        className="chip"
        aria-haspopup="dialog"
        aria-label={earlier.chip_label[language]}
        data-tip={earlier.chip_tip[language]}
        onClick={() => versionDialog.current?.showModal()}
      >
        {earlier.chip}
      </button>
    );

  /** `leave` closes the drawer, once something in it is chosen. */
  const items = (leave: () => void): ReactNode => (
    <nav className="side-items" aria-label={uiText.menu[language]}>
      {/* In both copies, for what stands outside an open drawer is not announced. The key makes a repeated line a new node,
          so it is announced again. */}
      <div className="visually-hidden" role="status">
        {deletions === 0 ? null : <p key={deletions}>{uiText.deletion.done[language]}</p>}
      </div>
      <div className="side-middle">
        {texts.job_ad === null ? null : (
          <NewTabButton icon="check" href="/requirements" language={language} onClick={leave}>
            {texts.job_ad.menu[language]}
          </NewTabButton>
        )}
        {menuLinks.map(({ id, url, label, menuLabel }) => (
          <NewTabButton key={id} icon="document" href={url} language={language} onClick={leave}>
            {(menuLabel ?? label)[language]}
          </NewTabButton>
        ))}
        <a className="outlined" href={`mailto:${email}`} onClick={leave}>
          <Icon name="mail" />
          {texts.write_to[language]}
        </a>
        <NewTabButton icon="code" href="/agent" language={language} onClick={leave}>
          {uiText.for_agent[language]}
        </NewTabButton>
        <NewTabButton icon="shield" href="/docs#dane" language={language} onClick={leave}>
          {uiText.data_link[language]}
        </NewTabButton>
        <LanguageButtons
          language={language}
          onChoose={(chosen) => {
            leave();
            onChooseLanguage(chosen);
          }}
        />
        {open === null ? null : (
          <div className="side-pair">
            <button
              type="button"
              className="outlined"
              aria-haspopup="dialog"
              onClick={() => {
                leave();
                open.onOpenNote();
              }}
            >
              <Icon name="note" />
              {uiText.note[language]}
            </button>
            <button
              type="button"
              className="outlined"
              aria-pressed={open.areSourcesShown}
              data-tip={uiText[open.areSourcesShown ? "hide_sources" : "show_sources"][language]}
              onClick={() => {
                leave();
                open.onToggleSources();
              }}
            >
              <Icon name="quote" />
              {uiText.sources[language]}
            </button>
          </div>
        )}
        {talks.length === 0 ? null : (
          <TalkList
            found={found}
            search={hasSearch ? { query, onType: setQuery, onOpen: openSearch, onClose: closeSearch } : null}
            currentId={currentId}
            busy={busy}
            isShown={areTalksShown}
            onToggle={toggleTalks}
            onLeave={onLeave}
            onShowHit={(hit) => {
              leave();
              onShowHit(hit);
            }}
            onDelete={askToDelete}
            language={language}
          />
        )}
      </div>
      <div className="side-foot">
        <button
          type="button"
          className="outlined"
          disabled={busy}
          onClick={() => {
            leave();
            onNewConversation();
          }}
        >
          <Icon name="new" />
          {uiText.new_conversation[language]}
        </button>
      </div>
    </nav>
  );

  return (
    <>
      <aside ref={column} className="sidebar" tabIndex={-1}>
        <div className="side-top">
          <Portrait photo={photo} />
          <div className="who">
            <h1>{texts.title[language]}</h1>
            {badge}
          </div>
        </div>
        {items(() => {})}
      </aside>

      <header className="top">
        <Portrait photo={photo} />
        <div className="who">
          <h1>{texts.title[language]}</h1>
          {badge}
        </div>
        <IconButton
          ref={menuButton}
          icon="menu"
          name={uiText.menu[language]}
          aria-haspopup="dialog"
          onClick={() => {
            drawer.current?.showModal();
            showCurrentTalk(drawer.current);
          }}
        />
      </header>

      <dialog
        ref={drawer}
        className="drawer"
        aria-label={uiText.menu[language]}
        onKeyDown={keepTabInside}
        onClose={() => {
          endUnseenSearch();
          takeFocusBack();
        }}
        onClick={closeFromBackdrop}
      >
        <div className="sidebar">
          <div className="side-top">
            <Portrait photo={photo} />
            <div className="who">
              <h2>{texts.title[language]}</h2>
              {badge}
            </div>
            <IconButton icon="close" name={uiText.close[language]} onClick={() => drawer.current?.close()} />
          </div>
          {items(() => drawer.current?.close())}
        </div>
      </dialog>

      {earlier === null ? null : (
        <Dialog ref={versionDialog} heading={earlier.heading[language]} language={language}>
          <EarlierVersionList earlier={earlier} language={language} />
        </Dialog>
      )}

      {asked === null ? null : (
        <DeleteTalkDialog
          ref={deleteDialog}
          talk={asked}
          texts={texts}
          language={language}
          onClose={() => setAsked(null)}
          onDeleted={() => finishDeletion(asked.id)}
        />
      )}
    </>
  );
}
