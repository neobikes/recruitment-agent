"use client";

import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import type { ChatTexts, EarlierVersion, Language, Photo, ProfileLink, Talk } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { closeFromBackdrop, Dialog } from "./dialog.tsx";
import { Icon, IconButton, type IconName } from "./icons.tsx";
import { LanguageButtons } from "./language-switch.tsx";
import { NewTabLink } from "./new-tab-link.tsx";
import { Portrait } from "./photo.tsx";
import { useShown } from "./shown-state.ts";
import { TalkList } from "./talk-list.tsx";

// What stands beside the chat: a column on a wide screen, and on a narrow one a bar at the top whose button opens the same
// column as a drawer.

/** Where the stylesheet shows the column and takes the bar away. */
const WIDE = "(width >= 1024px)";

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
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)")];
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
  onNewConversation,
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
  onNewConversation: () => void;
}) {
  const column = useRef<HTMLElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  // One for every badge, beside the drawer: a dialog open inside a closed one would block the page and not be seen.
  const versionDialog = useRef<HTMLDialogElement>(null);
  const earlier = texts.earlier_version;
  // One for the column and the drawer.
  const [areTalksShown, toggleTalks] = useShown("talks");

  // On a wide screen the column stands there, and a drawer left open would block the page.
  useEffect(() => {
    const wide = window.matchMedia(WIDE);
    const close = () => {
      if (wide.matches) drawer.current?.close();
    };
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, []);

  // After a load, and each time the list is unfolded.
  useEffect(() => {
    showCurrentTalk(column.current);
    showCurrentTalk(drawer.current);
  }, [areTalksShown]);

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
      <div className="side-middle">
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
        <TalkList
          talks={talks}
          currentId={currentId}
          busy={busy}
          isShown={areTalksShown}
          onToggle={toggleTalks}
          onLeave={onLeave}
          language={language}
        />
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
      <aside ref={column} className="sidebar">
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
        // Safari focuses no button on a click, so there the browser would have nothing to give the focus back to.
        onClose={() => menuButton.current?.focus()}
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
    </>
  );
}
