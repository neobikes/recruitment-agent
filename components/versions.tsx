"use client";

import { useId, type ReactNode, type Ref } from "react";
import { placeKey } from "../lib/ratings.ts";
import { styleKey } from "../lib/style.ts";
import type { ChatTexts, Language, RatedPlace, RestyledPayload, ShownTurn, Style } from "../lib/types.ts";
import { styleName, uiText } from "../lib/ui-text.ts";
import { AnswerLinks, AnswerText } from "./answer.tsx";
import { type Reading, useListening } from "./listen.tsx";
import { QuoteList, QuotesScope } from "./quotes.tsx";
import { RatedRow } from "./rating.tsx";
import type { RatingsOfPage } from "./ratings-state.ts";

interface Shared {
  texts: ChatTexts;
  reading: Reading;
  ratings: RatingsOfPage;
  /** With them go the numbers in an answer. */
  areSourcesShown: boolean;
  /** The screen's. */
  language: Language;
}

/** One version of an answer, with what is done with it. */
function Version({
  name,
  shown: { style, answer },
  turn: { conversationId, place: turn, noted },
  links,
  ...shared
}: Shared & {
  /** Tells it from the other version of the turn. */
  name: "first" | "restyled";
  shown: RestyledPayload;
  turn: ShownTurn;
  links: ReactNode;
}) {
  const { texts, ratings, areSourcesShown, language } = shared;
  const place: RatedPlace = { conversationId, turn, style: styleKey(style) };
  const listening = useListening({ ...shared, answer, style, place, onPress: () => ratings.dismissSaved(place) });
  return (
    <>
      <AnswerText
        id={listening.answerId}
        answer={answer}
        texts={texts}
        version={name}
        isNoted={noted}
        areSourcesShown={areSourcesShown}
      />
      {/* The key: a rewrite in a third style takes the place of the second, and not its open field. */}
      <RatedRow
        key={placeKey(place)}
        place={place}
        ratings={ratings}
        texts={texts}
        language={language}
        links={links}
        listening={listening}
      />
    </>
  );
}

/**
 * An answer of the conversation and, once it was asked for in another style, that version beside it. What the two share,
 * the links and the quotes, stands once.
 */
export function Versions({
  turn,
  rewrittenRef,
  ...shared
}: Shared & {
  turn: ShownTurn;
  /** Takes the version in the other style. */
  rewrittenRef: Ref<HTMLElement>;
}) {
  const id = useId();
  const { answer, style, noted, restyled } = turn;
  const { areSourcesShown, language } = shared;
  const isAlone = restyled === null;
  const heading = (name: "first" | "restyled", of: Style) => (
    <h3 id={`${id}-${name}`} className="version-name">
      {styleName(of)[language]}
    </h3>
  );
  // The first version stands at the same place in both cases, so its open field and its reading stay when the second comes.
  return (
    <QuotesScope answer={answer} isOpenAtFirst={noted} areShown={areSourcesShown}>
      <div className="versions">
        <div className={isAlone ? undefined : "compared"}>
          <section className="version" aria-labelledby={isAlone ? undefined : `${id}-first`}>
            {isAlone ? null : heading("first", style)}
            <Version
              {...shared}
              name="first"
              shown={{ style, answer }}
              turn={turn}
              links={isAlone ? <AnswerLinks answer={answer} /> : null}
            />
          </section>
          {restyled === null ? null : (
            <>
              <section ref={rewrittenRef} className="version" aria-labelledby={`${id}-restyled`}>
                {heading("restyled", restyled.style)}
                <Version {...shared} name="restyled" shown={restyled} turn={turn} links={null} />
              </section>
              <div className="shared" lang={answer.language}>
                <p className="aside">
                  {uiText[restyled.answer.text === answer.text ? "same_words" : "same_facts"][answer.language]}
                </p>
                <AnswerLinks answer={answer} />
              </div>
            </>
          )}
        </div>
      </div>
      {areSourcesShown ? <QuoteList answer={answer} heading="h3" isFoldable /> : null}
    </QuotesScope>
  );
}
