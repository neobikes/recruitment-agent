"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { spokenIn } from "../lib/language.ts";
import { MESSAGE_MAX_CHARS, messageLength } from "../lib/limits.ts";
import { piecesOf } from "../lib/pieces.ts";
import { saidTurn } from "../lib/search.ts";
import { isSameStyle } from "../lib/style.ts";
import { suggestedQuestions } from "../lib/suggestions.ts";
import { talkAddress, talkTitle } from "../lib/talk.ts";
import type {
  ChatRequest,
  Language,
  Ratings,
  RestyledPayload,
  RestyleRequest,
  ShownTurn,
  Style,
  Talk,
  WebAnswerPayload,
} from "../lib/types.ts";
import { UI_LANGUAGES, uiText } from "../lib/ui-text.ts";
import { Composer } from "./composer.tsx";
import { useDictation } from "./dictation.tsx";
import { useDraft } from "./draft.ts";
import { errorAction, errorText, NO_ANSWER, readError, type RequestError } from "./error-text.ts";
import { turnId, useFound } from "./found.ts";
import { useLanguageLoad } from "./language-switch.tsx";
import { useReading } from "./listen.tsx";
import { MindStillOn } from "./manner.tsx";
import { useManner } from "./manner-state.ts";
import { NewTabLink } from "./new-tab-link.tsx";
import { NoteDialog } from "./note.tsx";
import { PressButton } from "./press-button.tsx";
import { useRatings } from "./ratings-state.ts";
import { Sidebar, type SidebarProps } from "./sidebar.tsx";
import { useShown } from "./shown-state.ts";
import { TipBubble, useTip } from "./tooltip.tsx";
import { Versions } from "./versions.tsx";
import { Waiting } from "./waiting.tsx";
import { SnowSwitch, useSnowRoom, Winter } from "./winter.tsx";

const STARTERS_AFTER_ANSWER = 2;
/** A longer question stands in smaller letters. */
const LONG_QUESTION_CHARS = 160;

export interface StoredConversation {
  id: string;
  turns: ShownTurn[];
  ratings: Ratings;
}

export interface ChatProps extends SidebarProps {
  language: Language;
  /** Null when there is none. */
  stored: StoredConversation | null;
  /** The browser's own conversations, the one asked in last first. */
  talks: readonly Talk[];
  /**
   * Why the conversation the address names does not open: this browser does not have it, for it has ended or was never
   * this browser's, or its record cannot be read. Null when it opens, or when the address names none.
   */
  missing: "elsewhere" | "unreadable" | null;
  isWinter: boolean;
}

/** What is on its way, one at a time: the answer to a question, or the last answer in another style. */
type Asked = { question: string } | { style: Style };

/** An error and what met it, which a second try asks for again. */
interface Failure extends RequestError {
  asked: Asked;
}

const never = () => () => {};

/** False while the page still stands as the server sent it, before what the browser's tab keeps has been read. */
function useIsInBrowser(): boolean {
  return useSyncExternalStore(never, () => true, () => false);
}

export function Chat({ language, stored, talks: storedTalks, missing: storedMissing, isWinter, ...sidebar }: ChatProps) {
  const { texts } = sidebar;
  const [turns, setTurns] = useState<ShownTurn[]>(stored?.turns ?? []);
  const [conversationId, setConversationId] = useState<string | null>(stored?.id ?? null);
  const [talks, setTalks] = useState(storedTalks);
  const [missing, setMissing] = useState(storedMissing);
  const field = useRef<HTMLTextAreaElement>(null);
  const requestId = useId();
  const [input, setInput] = useDraft(field);
  const [mannerState, manner] = useManner(stored?.id ?? null);
  const [mindOpen, setMindOpen] = useState(false);
  const [busy, setBusy] = useState<Asked | null>(null);
  const [error, setError] = useState<Failure | null>(null);
  /** How many rewrites have come since the page opened. */
  const [rewrites, setRewrites] = useState(0);
  /** The request that leaves the last conversation: the next question waits for it, or it would drop the new one. */
  const leaving = useRef<Promise<unknown>>(Promise.resolve());
  /** The conversation the address stands for; undefined when it is one that does not open. */
  const addressed = useRef(storedMissing === null ? conversationId : undefined);
  const { isLoading: isLoadingLanguage, choose: chooseLanguage } = useLanguageLoad(language);
  const isInBrowser = useIsInBrowser();
  const [areSourcesShown, toggleSources] = useShown("sources");
  const [isSnowShown, toggleSnow] = useShown("snow");
  const [hasSnowRoom, snowSpace] = useSnowRoom();
  const tip = useTip();
  const noteDialog = useRef<HTMLDialogElement>(null);
  const conversation = useRef<HTMLElement>(null);
  const newest = useRef<HTMLLIElement>(null);
  const rewritten = useRef<HTMLElement>(null);
  const ratings = useRatings(stored?.ratings ?? {});
  const reading = useReading();
  const found = useFound();
  const dictation = useDictation(field, setInput, reading.stop);
  const { usesMicrophone } = dictation;
  useEffect(() => reading.yieldMicrophone(usesMicrophone), [reading, usesMicrophone]);
  const isConcise = mannerState.style.concise;
  // „Zwięźle” asks for the answer in fewer words, so the long one falls silent.
  useEffect(() => {
    if (isConcise) reading.stop();
  }, [reading, isConcise]);
  const waiting = busy !== null && "question" in busy ? busy.question : null;
  const isRestyling = busy !== null && "style" in busy;

  // The panel's button is hidden with the field, so a panel left open would give the focus to nothing.
  if (dictation.isOpen && mindOpen) setMindOpen(false);

  // Not while the page is loading in another language: Next.js begins that load again when the address changes.
  useEffect(() => {
    if (isLoadingLanguage || missing !== null || addressed.current === conversationId) return;
    addressed.current = conversationId;
    window.history.replaceState(null, "", talkAddress(conversationId));
  }, [conversationId, missing, isLoadingLanguage]);

  // To the hit the page was opened at, or else to the newest question, after a reload and with each one asked; an answer
  // that comes moves nothing. After a reload only once hidden sources are out of the way, which would pull the question up
  // behind them, and once Next.js follows the changes of the address: it would bring the place of a hit back.
  useEffect(() => {
    if (isInBrowser && !found.showOpened()) newest.current?.scrollIntoView({ block: "start" });
  }, [isInBrowser, found]);
  useEffect(() => {
    if (waiting !== null) newest.current?.scrollIntoView({ block: "start" });
  }, [waiting]);
  useEffect(() => {
    const view = conversation.current;
    const version = rewritten.current;
    if (rewrites === 0 || view === null || version === null) return;
    // One higher than the view is read from its beginning. On a low screen the page is the view.
    const isHigh = version.offsetHeight > Math.min(view.clientHeight, window.innerHeight);
    version.scrollIntoView({ block: isHigh ? "start" : "nearest" });
  }, [rewrites]);

  function fail(failure: RequestError, asked: Asked) {
    setError({ ...failure, asked });
    // The stored conversation is gone, so the next question begins another.
    if (failure.code === "conversation_not_found") {
      setTalks((current) => current.filter(({ id }) => id !== conversationId));
      setConversationId(null);
      manner.belongsTo(null);
    }
  }

  // `typed` says the question came from the field: only then is the field cleared, and given back on a failure, so a
  // ready question neither reads nor wipes what the visitor is typing.
  async function send(question: string, typed: boolean) {
    if (question === "" || busy !== null) return;
    const asked: Asked = { question };
    if (messageLength(question) > MESSAGE_MAX_CHARS) {
      setError({ code: "message_too_long", retryAfterS: null, asked });
      return;
    }
    const failed = (failure: RequestError) => {
      fail(failure, asked);
      // What the visitor has typed since stays.
      if (typed) setInput((current) => (current === "" ? question : current));
    };
    reading.stop();
    found.clear();
    setError(null);
    setMissing(null);
    setBusy(asked);
    if (typed) {
      setInput("");
      dictation.clear();
    }
    try {
      const { style, note } = mannerState;
      const body: ChatRequest = { message: question, concise: style.concise };
      if (note !== null) body.mind = note.text;
      if (conversationId !== null) body.conversation_id = conversationId;
      await leaving.current;
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        failed(await readError(response));
        return;
      }
      const { conversation_id, turn: place, ai_generated: _, ...answer } = (await response.json()) as WebAnswerPayload;
      const noted = note !== null;
      setTurns((current) => [
        ...current,
        { conversationId: conversation_id, place, question, answer, style, noted, restyled: null },
      ]);
      // The turns of a conversation that is gone may stand above.
      const first = turns.find((turn) => turn.conversationId === conversation_id)?.question ?? question;
      // By this clock until the next load brings the server's.
      const row = { id: conversation_id, title: talkTitle(first), at: new Date().toISOString() };
      const said = saidTurn(place, question, [answer]);
      setTalks((current) => [
        { ...row, turns: [...(current.find(({ id }) => id === conversation_id)?.turns ?? []), said] },
        ...current.filter(({ id }) => id !== conversation_id),
      ]);
      setConversationId(conversation_id);
      manner.belongsTo(conversation_id);
      manner.spend(note);
    } catch {
      failed(NO_ANSWER);
    } finally {
      setBusy(null);
    }
  }

  async function restyle(style: Style) {
    const last = turns.at(-1);
    if (busy !== null || conversationId === null || last === undefined) return;
    const asked: Asked = { style };
    reading.stop();
    setError(null);
    setBusy(asked);
    try {
      const body: RestyleRequest = { conversation_id: conversationId, turn: last.place, concise: style.concise };
      const response = await fetch("/api/restyle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        fail(await readError(response), asked);
        return;
      }
      const restyled = (await response.json()) as RestyledPayload;
      setTurns((current) => current.map((turn) => (turn === last ? { ...turn, restyled } : turn)));
      const said = saidTurn(last.place, last.question, [last.answer, restyled.answer]);
      setTalks((current) =>
        current.map((talk) =>
          talk.id === conversationId
            ? { ...talk, turns: talk.turns.map((turn) => (turn.place === last.place ? said : turn)) }
            : talk,
        ),
      );
      setRewrites((count) => count + 1);
    } catch {
      fail(NO_ANSWER, asked);
    } finally {
      setBusy(null);
    }
  }

  function askStarter(question: string, focusField: boolean) {
    if (focusField) field.current?.focus();
    void send(question, false);
  }

  function retry({ code, asked }: Failure, focusField: boolean) {
    if (focusField) field.current?.focus();
    if ("style" in asked) {
      void restyle(asked.style);
      return;
    }
    const { question } = asked;
    const typed = input.trim();
    // A question that is too long never left the field, where it can be shortened; any other is sent as it was.
    if (code === "message_too_long") void send(typed, true);
    else void send(question, typed === question);
  }

  function turnMindOff(focusField: boolean) {
    if (focusField) field.current?.focus();
    manner.turnOff();
  }

  function startNew(focusField: boolean) {
    if (focusField) field.current?.focus();
    dictation.cancel(focusField);
    reading.stop();
    found.clear();
    setTurns([]);
    setConversationId(null);
    setMissing(null);
    setError(null);
    manner.clear();
    setMindOpen(false);
    // One that fails brings the old conversation back with a reload and harms nothing else. `keepalive` lets it end
    // when the page is left at once.
    leaving.current = fetch("/api/chat", { method: "DELETE", keepalive: true }).catch(() => undefined);
  }

  function forget(id: string) {
    setTalks((current) => current.filter((talk) => talk.id !== id));
    if (id === conversationId) startNew(false);
  }

  /** The entry of the history that is left names its conversation: plain `/` opens whichever is asked in last. */
  function leaveForAnother() {
    if (conversationId !== null) window.history.replaceState(null, "", talkAddress(conversationId));
  }

  /** What is being read keeps its place: not every browser sees to that when something above it goes or comes. */
  function turnSources() {
    const view = conversation.current;
    const top = Math.max(0, view?.getBoundingClientRect().top ?? 0);
    const read = [...(view?.querySelectorAll(".question, .version, .starters") ?? [])].find(
      (part) => part.getBoundingClientRect().bottom > top,
    );
    if (view === null || read === undefined) {
      toggleSources();
      return;
    }
    const before = read.getBoundingClientRect().top;
    const moved = () => read.getBoundingClientRect().top - before;
    flushSync(toggleSources);
    view.scrollBy(0, moved());
    // On a low screen the page is the view.
    window.scrollBy(0, moved());
  }

  const questions = new Set(turns.map(({ question }) => question));
  // A starter asked before the language was switched is asked, whichever language it stood in.
  const starters = texts.starters[language].filter(
    (_, index) => !UI_LANGUAGES.some((each) => questions.has(texts.starters[each][index])),
  );
  const starterButtons = (ready: readonly string[], spoken: Language) =>
    ready.length === 0 ? null : (
      <div className="starters">
        {ready.map((question) => (
          <PressButton
            key={question}
            lang={spoken}
            disabled={busy !== null}
            onPress={(focusField) => askStarter(question, focusField)}
          >
            {question}
          </PressButton>
        ))}
      </div>
    );

  const lastAnswer = turns.at(-1)?.answer;
  // An answer stored before the questions were chosen for it is followed by two of the first ones.
  const suggestions =
    lastAnswer === undefined || lastAnswer.next === null
      ? { ready: starters.slice(0, STARTERS_AFTER_ANSWER), spoken: language }
      : {
          ready: suggestedQuestions(lastAnswer, texts.topics).filter((question) => !questions.has(question)),
          spoken: lastAnswer.language,
        };

  // The question that waits stands where its answer will, so the element, and with it the view, stays when it comes.
  const shown: (ShownTurn | { question: string; answer: null })[] =
    waiting === null ? turns : [...turns, { question: waiting, answer: null }];
  const lastTurn = turns.at(-1);
  const announced = lastTurn?.restyled?.answer ?? lastTurn?.answer;

  const { style: wanted } = mannerState;
  const canRestyle =
    conversationId !== null &&
    lastTurn !== undefined &&
    piecesOf(lastTurn.answer).length > 0 &&
    ![lastTurn, lastTurn.restyled].some((version) => version !== null && isSameStyle(version.style, wanted));

  function errorButton(failed: Failure) {
    // No second try can rewrite an answer whose conversation is gone.
    const isOver = "style" in failed.asked && failed.code === "conversation_not_found";
    switch (isOver ? "new_conversation" : errorAction(failed.code)) {
      case "retry":
        return (
          <PressButton className="filled" onPress={(focusField) => retry(failed, focusField)}>
            {uiText.retry[language]}
          </PressButton>
        );
      case "write_to":
        return (
          <a className="filled" href={`mailto:${sidebar.email}`}>
            {texts.write_to[language]}
          </a>
        );
      case "new_conversation":
        return (
          <PressButton className="filled" onPress={startNew}>
            {uiText.new_conversation[language]}
          </PressButton>
        );
    }
  }

  const isEmpty = shown.length === 0;
  const hasSnow = isEmpty && isWinter;
  // Only once the page has started: the server does not know whether the tab has the snow switched off.
  const isSnowing = isInBrowser && isSnowShown && hasSnowRoom;
  return (
    <div className="screen">
      <Sidebar
        {...sidebar}
        language={language}
        onChooseLanguage={chooseLanguage}
        busy={busy !== null}
        isEmpty={isEmpty}
        open={
          turns.length === 0
            ? null
            : {
                areSourcesShown,
                onToggleSources: turnSources,
                onOpenNote: () => noteDialog.current?.showModal(),
              }
        }
        talks={talks}
        currentId={conversationId}
        onLeave={leaveForAnother}
        onShowHit={found.show}
        onDeleted={forget}
        onNewConversation={() => startNew(false)}
        tip={tip}
      />

      <div className="talk">
        <main ref={conversation} className="conversation">
          <ol>
            <li className={isEmpty ? "opening welcome" : "opening"}>
              {hasSnow ? (
                <SnowSwitch isSnowing={isSnowing} hasRoom={hasSnowRoom} onToggle={toggleSnow} language={language} />
              ) : null}
              {missing === null ? null : (
                <p className="error" role="status">
                  {(missing === "unreadable" ? uiText.talk_unreadable : uiText.talk_elsewhere)[language]}
                </p>
              )}
              <h2 className="hello">{texts.hello[language]}</h2>
              <p>{texts.greeting[language]}</p>
              {texts.job_ad === null ? null : (
                <p className="invitation">
                  <NewTabLink href="/requirements" language={language}>
                    {texts.job_ad.invitation[language]}
                  </NewTabLink>
                </p>
              )}
              <p className="who-reads">
                {texts.who_reads[language]} <span id={requestId}>{uiText.no_client_data[language]}</span>{" "}
                <NewTabLink href="/docs#dane" language={language}>
                  {uiText.data_short[language]}
                </NewTabLink>
              </p>
              {isEmpty && mannerState.isCarried && mannerState.note !== null ? (
                <MindStillOn note={mannerState.note} onTurnOff={turnMindOff} language={language} />
              ) : null}
              {isEmpty ? starterButtons(starters, language) : null}
            </li>
            {shown.map((turn, index) => (
              <li
                key={index}
                // The turns of a conversation that is gone may stand above, at the same places.
                id={turn.answer !== null && turn.conversationId === conversationId ? turnId(turn.place) : undefined}
                className="turn"
                ref={index === shown.length - 1 ? newest : null}
              >
                <h2
                  className={turn.question.length > LONG_QUESTION_CHARS ? "question long" : "question"}
                  lang={spokenIn(turn.question)}
                >
                  {turn.question}
                </h2>
                {turn.answer === null ? (
                  <Waiting work="answer" line={texts.waiting_chat[language]} language={language} />
                ) : (
                  <Versions
                    turn={turn}
                    email={sidebar.email}
                    texts={texts}
                    reading={reading}
                    ratings={ratings}
                    areSourcesShown={areSourcesShown}
                    language={language}
                    rewrittenRef={index === shown.length - 1 ? rewritten : null}
                  />
                )}
                {turn.answer === null || index < shown.length - 1 ? null : (
                  <div className="after">
                    {isRestyling ? (
                      <Waiting work="rewrite" line={uiText.restyling[language]} language={language} />
                    ) : null}
                    {starterButtons(suggestions.ready, suggestions.spoken)}
                  </div>
                )}
              </li>
            ))}
          </ol>
          {hasSnow ? <Winter isSnowing={isSnowing} space={snowSpace} /> : null}
        </main>

        <Composer
          texts={texts}
          email={sidebar.email}
          language={language}
          busy={busy !== null}
          field={field}
          describedBy={requestId}
          input={input}
          onInput={setInput}
          dictation={dictation}
          onSubmit={() => void send(input.trim(), true)}
          onRestyle={
            canRestyle
              ? (focusField) => {
                  if (focusField) field.current?.focus();
                  void restyle(wanted);
                }
              : null
          }
          mannerState={mannerState}
          manner={manner}
          mindOpen={mindOpen}
          onMindOpen={setMindOpen}
          tip={tip}
        >
          {/* Announces the newest message of the assistant alone: a live list would read the question and the sources again
              too. The key makes a repeated answer a new node, so it is announced again. */}
          <div className="visually-hidden" aria-live="polite">
            {announced === undefined ? null : (
              <p key={`${turns.length} ${rewrites}`} lang={announced.language}>
                {announced.text}
              </p>
            )}
          </div>
          {error === null ? null : (
            <div className="error" role="alert">
              <p>{errorText(error, texts, language)}</p>
              {errorButton(error)}
            </div>
          )}
        </Composer>
      </div>

      <NoteDialog ref={noteDialog} turns={turns} texts={texts} language={language} />
      <TipBubble tip={tip} />
    </div>
  );
}
