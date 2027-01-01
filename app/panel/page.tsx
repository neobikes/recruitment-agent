import { candidate } from "../../candidate/index.ts";
import { AnswerLinks, AnswerText } from "../../components/answer.tsx";
import { ArrowLink } from "../../components/arrow-link.tsx";
import { QuoteList, QuotesScope } from "../../components/quotes.tsx";
import { RatingLine, ratingCounts } from "../../components/rating-line.tsx";
import { TokenForm } from "../../components/token-form.tsx";
import { formatMoment, formatSeconds, formatUsd } from "../../lib/format.ts";
import { SPEND_CAP_MICRO_USD } from "../../lib/keys.ts";
import { utcMonth } from "../../lib/limits.ts";
import { pageOwner } from "../../lib/page-session.ts";
import { countRatings, placeKey, placesOf } from "../../lib/ratings.ts";
import { type ConversationList, store, StoreUnavailable } from "../../lib/store.ts";
import { styleKey } from "../../lib/style.ts";
import type {
  AccessTexts,
  AnswerStatus,
  AnswerTexts,
  Conversation,
  Mode,
  Rating,
  Ratings,
  Style,
  Turn,
} from "../../lib/types.ts";
import { styleWord, uiText } from "../../lib/ui-text.ts";
import styles from "./panel.module.css";

// The owner's page, in Polish. It only reads: nothing on it changes anything. Whoever has no valid owner's cookie gets
// the field for a token, which comes back to the same address, so that a link of a mail opens its conversation.

const { texts } = candidate;
// Named one by one: what an answer and the form are shown with goes to the browser.
const answerTexts: AnswerTexts = {
  estimate_label: texts.estimate_label,
  mind_proof: texts.mind_proof,
  translated: texts.translated,
};
const accessTexts: AccessTexts = { access_ended: texts.access_ended, quota: texts.quota, paused: texts.paused };

const STATUS_LABEL: Record<AnswerStatus, string> = {
  answered: "odpowiedź",
  unknown: "bez odpowiedzi",
  declined: "stałe zdanie",
};
const MODE_LABEL: Record<Mode, string> = { chat: "czat", process: "opis procesu" };

const moment = (iso: string) => formatMoment(iso, "pl");
/** The time an answer took; nothing for one stored before that was kept. */
const taken = (seconds: number | null) => (seconds === null ? [] : [formatSeconds(seconds, "pl")]);
const usd = (microUsd: number, digits: number) => formatUsd(microUsd, digits, "pl");

function linkTo(id: string): string {
  return `/panel?c=${encodeURIComponent(id)}`;
}

function TurnView({ turn, ratingOf }: { turn: Turn; ratingOf: (style: Style) => Rating | undefined }) {
  const { at, mode, question, style, mind, answer, restyled, costMicroUsd, seconds, refusals } = turn;
  const shown = { texts: answerTexts, isNoted: mind !== null, areSourcesShown: true };
  return (
    <li className={styles.turn}>
      <QuotesScope answer={answer} isOpenAtFirst areShown>
        <p className={styles.meta}>
          {[
            moment(at),
            MODE_LABEL[mode],
            `styl: ${styleWord(style, "pl")}`,
            STATUS_LABEL[answer.status],
            usd(costMicroUsd, 4),
            ...taken(seconds),
          ].join(" · ")}
        </p>
        <h3 className={styles.question}>{question}</h3>
        {mind === null ? null : <p className={styles.note}>{uiText.mind_name.pl}: {mind}</p>}
        <AnswerText {...shown} answer={answer} version="first" />
        <AnswerLinks answer={answer} />
        <RatingLine rating={ratingOf(style)} language="pl" />
        <QuoteList answer={answer} texts={answerTexts} heading="h4" isFoldable={false} />
        {refusals.length === 0 ? null : (
          <p className={styles.meta}>Powody odrzucenia odpowiedzi modelu: {refusals.join(", ")}</p>
        )}
        {restyled.map((rewrite) => {
          const key = styleKey(rewrite.style);
          return (
            <section key={key} className={styles.rewrite}>
              <p className={styles.meta}>
                {[
                  "przepisana odpowiedź",
                  `styl: ${styleWord(rewrite.style, "pl")}`,
                  usd(rewrite.costMicroUsd, 4),
                  ...taken(rewrite.seconds),
                ].join(" · ")}
              </p>
              <AnswerText {...shown} answer={rewrite.answer} version={key} />
              <RatingLine rating={ratingOf(rewrite.style)} language="pl" />
            </section>
          );
        })}
      </QuotesScope>
    </li>
  );
}

/** The conversation the address names; null when it is not there. */
type OpenConversation = Conversation | "unreadable" | null;

function ConversationView({ conversation, ratings }: { conversation: OpenConversation; ratings: Ratings }) {
  return (
    <section className={styles.section}>
      <h2>Rozmowa</h2>
      {conversation === null || conversation === "unreadable" ? (
        <p className={styles.empty}>{(conversation === null ? uiText.view.gone : uiText.view.unreadable_one).pl}</p>
      ) : (
        <>
          <p className={styles.meta}>
            {[
              moment(conversation.createdAt),
              conversation.recipient,
              conversation.channel,
              usd(conversation.costMicroUsd, 4),
            ].join(" · ")}
          </p>
          <ol className={styles.turns}>
            {conversation.turns.map((turn, index) => (
              <TurnView
                key={index}
                turn={turn}
                ratingOf={(style) =>
                  ratings[placeKey({ conversationId: conversation.id, turn: index, style: styleKey(style) })]
                }
              />
            ))}
          </ol>
        </>
      )}
      <p>
        <ArrowLink to="back" href="/panel">
          lista rozmów
        </ArrowLink>
      </p>
    </section>
  );
}

function Conversations({ list, ratings }: { list: ConversationList; ratings: Ratings }) {
  const { conversations, unreadable, cut } = list;
  return (
    <section className={styles.section}>
      <h2>Rozmowy ({conversations.length})</h2>
      {cut ? <p className={styles.empty}>To najnowsze rozmowy; starszych tu nie ma.</p> : null}
      {unreadable.length === 0 ? null : (
        <p className={styles.empty}>{uiText.view.unreadable.pl.replace("{n}", () => String(unreadable.length))}</p>
      )}
      {conversations.length === 0 ? <p className={styles.empty}>Brak.</p> : null}
      <ul className={styles.list}>
        {conversations.map((conversation) => {
          const { id, createdAt, recipient, channel, turns, costMicroUsd } = conversation;
          const counts = ratingCounts(countRatings(ratings, [conversation]), "pl");
          return (
            <li key={id}>
              <a href={linkTo(id)}>
                <span className={styles.when}>{moment(createdAt)}</span>
                <strong>{recipient}</strong>
                <span className={styles.meta}>{channel}</span>
                <span className={styles.meta}>pytań: {turns.length}</span>
                <span className={styles.meta}>{usd(costMicroUsd, 4)}</span>
                {counts.length === 0 ? null : <span className={styles.meta}>oceny: {counts.join(" · ")}</span>}
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Gaps({ list: { conversations, cut } }: { list: ConversationList }) {
  const open = conversations
    .flatMap(({ id, turns }) => turns.map(({ at, question, answer }) => ({ id, at, question, gaps: answer.missing })))
    .filter(({ gaps }) => gaps.length > 0)
    .sort((a, b) => b.at.localeCompare(a.at));
  return (
    <section className={styles.section}>
      <h2>
        {cut ? "Czego asystent nie wiedział w rozmowach z listy" : "Czego asystent nie wiedział"} ({open.length})
      </h2>
      {open.length === 0 ? <p className={styles.empty}>Brak.</p> : null}
      <ul className={styles.list}>
        {open.map(({ id, at, question, gaps }, index) => (
          <li key={index}>
            <a href={linkTo(id)}>
              <span className={styles.when}>{moment(at)}</span>
              <span className={styles.question}>{question}</span>
              <span className={styles.meta}>{gaps.join(" ")}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface PanelData {
  list: ConversationList;
  spent: number;
  /** Undefined when the address names no conversation. */
  open: OpenConversation | undefined;
  /** Of the conversations of the list and of the open one. */
  ratings: Ratings;
}

async function opened(id: string): Promise<OpenConversation> {
  const { conversations, unreadable } = await store().loadConversations([id]);
  return conversations.at(0) ?? (unreadable.length > 0 ? "unreadable" : null);
}

async function read(id: string | null): Promise<PanelData | "signed_out" | "store_failed"> {
  try {
    if ((await pageOwner()) === null) return "signed_out";
    const [list, spent, open] = await Promise.all([
      store().listConversations(),
      store().spentMicroUsd(utcMonth(new Date())),
      id === null ? undefined : opened(id),
    ]);
    const shown = typeof open === "object" && open !== null ? [...list.conversations, open] : list.conversations;
    const ratings = await store().loadRatings(shown.flatMap(placesOf));
    return { list, spent, open, ratings };
  } catch (error) {
    if (error instanceof StoreUnavailable) return "store_failed";
    throw error;
  }
}

export default async function PanelPage({ searchParams }: PageProps<"/panel">) {
  const { c } = await searchParams;
  const data = await read(typeof c === "string" && c !== "" ? c : null);
  if (data === "signed_out") {
    return (
      <main className="plain-page" lang="pl">
        <h1>Panel właściciela</h1>
        <TokenForm opens="owner" texts={accessTexts} language="pl" />
      </main>
    );
  }
  if (data === "store_failed") {
    return (
      <main className={styles.page} lang="pl">
        <p className="error" role="alert">
          {uiText.errors.try_later.pl}
        </p>
      </main>
    );
  }
  const { list, spent, open, ratings } = data;
  const total = list.conversations.reduce((sum, { costMicroUsd }) => sum + costMicroUsd, 0);
  return (
    <main className={styles.page} lang="pl">
      <h1>Panel właściciela · tylko do czytania</h1>
      <p className={styles.costs}>
        <span>
          wydane w tym miesiącu: {usd(spent, 2)} z {usd(SPEND_CAP_MICRO_USD, 1)}
        </span>
        <span>
          {list.cut ? "koszt rozmów z listy" : "koszt rozmów"}: {usd(total, 2)}
        </span>
      </p>
      {open === undefined ? null : <ConversationView conversation={open} ratings={ratings} />}
      <Conversations list={list} ratings={ratings} />
      <Gaps list={list} />
    </main>
  );
}
