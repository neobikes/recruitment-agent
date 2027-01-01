import type { Metadata } from "next";
import type { ReactNode } from "react";
import { candidate } from "../../candidate/index.ts";
import { AnswerLinks, AnswerText } from "../../components/answer.tsx";
import { ArrowLink } from "../../components/arrow-link.tsx";
import { LanguageSwitch } from "../../components/language-switch.tsx";
import { QuoteList, QuotesScope } from "../../components/quotes.tsx";
import { RatingLine, ratingCounts } from "../../components/rating-line.tsx";
import { screenLanguage } from "../../components/screen-language.ts";
import { formatDate, formatMoment, formatSeconds, formatUsd } from "../../lib/format.ts";
import { spokenIn } from "../../lib/language.ts";
import { QUOTATION } from "../../lib/note.ts";
import { pageView } from "../../lib/page-session.ts";
import { StoreUnavailable } from "../../lib/store.ts";
import { styleKey } from "../../lib/style.ts";
import type { AnswerTexts, Language } from "../../lib/types.ts";
import { styleWord, uiText } from "../../lib/ui-text.ts";
import {
  isUnreadable,
  type OpenedConversation,
  viewConversation,
  type ViewedConversation,
  type ViewedList,
  type ViewedTurn,
  type ViewedVersion,
  viewList,
} from "../../lib/view.ts";
import styles from "./view.module.css";

// A recipient's own conversations, for whoever holds the link of the view. It only reads.

const { profile, texts } = candidate;
const { view } = uiText;
// Named one by one: what an answer is shown with goes to the browser.
const answerTexts: AnswerTexts = {
  estimate_label: texts.estimate_label,
  mind_proof: texts.mind_proof,
  translated: texts.translated,
};

export async function generateMetadata(): Promise<Metadata> {
  return { title: texts.view_title[await screenLanguage()] };
}

const linkTo = (id: string) => `/view?c=${encodeURIComponent(id)}`;

/** The time, the way, the number of questions and the cost of a conversation. */
function factsOf({ createdAt, channel, questions, costMicroUsd }: ViewedConversation, language: Language) {
  return {
    moment: formatMoment(createdAt, language),
    rest: [
      view.channels[channel][language],
      `${view.questions_of[language]}: ${questions}`,
      formatUsd(costMicroUsd, 4, language),
    ],
  };
}

function List({ list, language }: { list: ViewedList; language: Language }) {
  const { conversations, unreadable, cut, questions, costMicroUsd, ratings } = list;
  const counts = ratingCounts(ratings, language);
  if (conversations.length === 0) {
    return (
      <>
        <p>{view.empty[language]}</p>
        <div className={styles.ways}>
          <a className="filled" href="/">
            {view.open_chat[language]}
          </a>
          <a className="outlined" href="/docs">
            {view.for_programs[language]}
          </a>
        </div>
      </>
    );
  }
  return (
    <>
      <div className={styles.sums}>
        <p>
          {view.conversations[language]}: {conversations.length} · {view.questions[language]}: {questions}
        </p>
        <p>
          {view.cost[language]}: {formatUsd(costMicroUsd, 4, language)} ({view.cost_note[language]})
        </p>
        {counts.length === 0 ? null : (
          <p>
            {view.ratings[language]}: {counts.join(" · ")}
          </p>
        )}
        {cut ? <p className={styles.meta}>{view.cut[language]}</p> : null}
        {unreadable === 0 ? null : (
          <p className={styles.meta}>{view.unreadable[language].replace("{n}", () => String(unreadable))}</p>
        )}
      </div>
      <ul className={styles.list}>
        {conversations.map((conversation) => {
          const { moment, rest } = factsOf(conversation, language);
          return (
            <li key={conversation.id}>
              <a href={linkTo(conversation.id)}>
                <span className={styles.title} lang={spokenIn(conversation.title)}>
                  {conversation.title}
                </span>
                <span className={styles.meta}>
                  {[moment, ...rest, ...ratingCounts(conversation.ratings, language)].join(" · ")}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** The time an answer took; nothing for one stored before that was kept. */
function secondsOf({ seconds }: ViewedVersion, language: Language): string[] {
  return seconds === null ? [] : [formatSeconds(seconds, language)];
}

function Version({
  version: { answer, costMicroUsd, rating },
  name,
  isNoted,
  isFirst,
  language,
}: {
  version: ViewedVersion;
  /** Among the versions of its turn. */
  name: string;
  isNoted: boolean;
  /** The links stand with the first version alone. */
  isFirst: boolean;
  language: Language;
}) {
  return (
    <>
      <AnswerText answer={answer} texts={answerTexts} version={name} isNoted={isNoted} areSourcesShown />
      {isFirst ? <AnswerLinks answer={answer} /> : null}
      <RatingLine rating={rating} language={language} />
      <p className={styles.meta}>
        {view.answer_cost[language]} {formatUsd(costMicroUsd, 4, language)}
      </p>
    </>
  );
}

function TurnView({ turn: { question, mind, first, rewrites }, language }: { turn: ViewedTurn; language: Language }) {
  const isNoted = mind !== null;
  return (
    <li className={styles.turn}>
      <QuotesScope answer={first.answer} isOpenAtFirst areShown>
        <h3 className={styles.title} lang={spokenIn(question)}>
          {question}
        </h3>
        <p className={styles.note}>
          {[
            ...secondsOf(first, language),
            `${view.style[language]} ${styleWord(first.style, language)}`,
            ...(mind === null ? [] : [`${uiText.mind_name[language]}: ${QUOTATION[language](mind)}`]),
          ].join(" · ")}
        </p>
        <Version version={first} name="first" isNoted={isNoted} isFirst language={language} />
        <QuoteList answer={first.answer} texts={answerTexts} heading="h4" isFoldable={false} />
        {rewrites.map((rewrite) => {
          const key = styleKey(rewrite.style);
          return (
            <section key={key} className={styles.rewrite}>
              <p className={styles.note}>
                {[`${view.rewritten[language]} ${styleWord(rewrite.style, language)}`, ...secondsOf(rewrite, language)].join(" · ")}
              </p>
              <Version version={rewrite} name={key} isNoted={isNoted} isFirst={false} language={language} />
            </section>
          );
        })}
      </QuotesScope>
    </li>
  );
}

function Opened({ opened, language }: { opened: OpenedConversation | "unreadable" | null; language: Language }) {
  const back = (
    <ArrowLink to="back" href="/view">
      {view.back[language]}
    </ArrowLink>
  );
  if (opened === null || opened === "unreadable") {
    return (
      <>
        {back}
        <p>{(opened === null ? view.gone : view.unreadable_one)[language]}</p>
      </>
    );
  }
  const { conversation, turns, newer, older } = opened;
  const { moment, rest } = factsOf(conversation, language);
  return (
    <>
      {back}
      <div>
        <h2>
          {view.heading[language]} {moment}
        </h2>
        <p className={styles.meta}>{rest.join(" · ")}</p>
      </div>
      <ol className={styles.turns}>
        {turns.map((turn, index) => (
          <TurnView key={index} turn={turn} language={language} />
        ))}
      </ol>
      <nav className={styles.neighbours}>
        {newer === null ? null : (
          <ArrowLink to="back" href={linkTo(newer)}>
            {view.newer[language]}
          </ArrowLink>
        )}
        {older === null ? null : (
          <ArrowLink to="forward" className={styles.older} href={linkTo(older)}>
            {view.older[language]}
          </ArrowLink>
        )}
      </nav>
    </>
  );
}

type Reading =
  | { state: "none" | "ended" | "failed" }
  | { state: "list"; exp: number; list: ViewedList }
  | { state: "opened"; exp: number; opened: OpenedConversation | "unreadable" | null };

async function read(id: string | null): Promise<Reading> {
  try {
    const session = await pageView();
    if (session.state !== "ok") return session;
    const { recipient, exp } = session;
    if (id === null) return { state: "list", exp, list: await viewList(recipient) };
    const opened = await viewConversation(recipient, id);
    return { state: "opened", exp, opened: opened ?? ((await isUnreadable(recipient, id)) ? "unreadable" : null) };
  } catch (error) {
    if (error instanceof StoreUnavailable) return { state: "failed" };
    throw error;
  }
}

function contentOf(reading: Reading, language: Language): ReactNode {
  switch (reading.state) {
    case "none":
      return <p>{view.closed[language]}</p>;
    case "ended":
      return (
        <>
          <p className="error" role="alert">
            {texts.access_ended[language]}
          </p>
          <a className="filled" href={`mailto:${profile.email}`}>
            {texts.write_to[language]}
          </a>
        </>
      );
    case "failed":
      return (
        <p className="error" role="alert">
          {uiText.errors.try_later[language]}
        </p>
      );
    case "list":
      return <List list={reading.list} language={language} />;
    case "opened":
      return <Opened opened={reading.opened} language={language} />;
  }
}

export default async function ViewPage({ searchParams }: PageProps<"/view">) {
  const { c } = await searchParams;
  const [language, reading] = await Promise.all([screenLanguage(), read(typeof c === "string" && c !== "" ? c : null)]);
  const ends = "exp" in reading ? formatDate(new Date(reading.exp * 1000).toISOString(), language) : null;
  return (
    <main className={styles.page}>
      <header className={`view-top ${styles.top}`}>
        <h1>{texts.view_title[language]}</h1>
        <LanguageSwitch language={language} />
      </header>
      {ends === null ? null : <p className={styles.lead}>{texts.view_lead[language].replace("{date}", ends)}</p>}
      {contentOf(reading, language)}
    </main>
  );
}
