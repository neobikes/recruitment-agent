"use client";

import { useId, type Ref } from "react";
import { placeKey } from "../lib/ratings.ts";
import { styleKey } from "../lib/style.ts";
import type { ChatTexts, Language, RatedPlace, RestyledPayload, ShownTurn, Style } from "../lib/types.ts";
import { styleName, uiText } from "../lib/ui-text.ts";
import { AnswerLinks, AnswerText } from "./answer.tsx";
import { ListenButton, type Reading } from "./listen.tsx";
import { QuoteList, QuotesScope } from "./quotes.tsx";
import { RatedRow } from "./rating.tsx";
import type { RatingsOfPage } from "./ratings-state.ts";

/**
 * An answer of the conversation and, once it was asked for in another style, that version beside it. What the two share,
 * the links and the quotes, stands once.
 */
export function Versions({
  turn: { conversationId, place: turn, answer, style, noted, restyled },
  texts,
  reading,
  ratings,
  areSourcesShown,
  language,
  rewrittenRef,
}: {
  turn: ShownTurn;
  texts: ChatTexts;
  reading: Reading;
  ratings: RatingsOfPage;
  /** With them go the numbers in an answer. */
  areSourcesShown: boolean;
  /** The screen's. */
  language: Language;
  /** Takes the version in the other style. */
  rewrittenRef: Ref<HTMLElement>;
}) {
  const id = useId();
  const isAlone = restyled === null;
  const version = (name: "first" | "restyled", { style: of, answer: shown }: RestyledPayload) => {
    const place: RatedPlace = { conversationId, turn, style: styleKey(of) };
    return (
      <>
        {isAlone ? null : (
          <h3 id={`${id}-${name}`} className="version-name">
            {styleName(of)[language]}
          </h3>
        )}
        <AnswerText
          answer={shown}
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
          links={isAlone ? <AnswerLinks answer={shown} /> : null}
        >
          <ListenButton reading={reading} answer={shown} texts={texts} language={language} />
        </RatedRow>
      </>
    );
  };
  // The first version stands at the same place in both cases, so its open field and its reading stay when the second comes.
  return (
    <QuotesScope answer={answer} isOpenAtFirst={noted} areShown={areSourcesShown}>
      <div className="versions">
        <div className={isAlone ? undefined : "compared"}>
          <section className="version" aria-labelledby={isAlone ? undefined : `${id}-first`}>
            {version("first", { style, answer })}
          </section>
          {restyled === null ? null : (
            <>
              <section ref={rewrittenRef} className="version" aria-labelledby={`${id}-restyled`}>
                {version("restyled", restyled)}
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
