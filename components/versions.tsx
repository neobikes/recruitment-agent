"use client";

import { useId, useState, type ReactNode, type Ref } from "react";
import { gapMail } from "../lib/mail-link.ts";
import { restsOn } from "../lib/quotes.ts";
import { placeKey } from "../lib/ratings.ts";
import { styleKey } from "../lib/style.ts";
import type { ChatTexts, Language, RatedPlace, RestyledPayload, ShownTurn, Style } from "../lib/types.ts";
import { styleName, uiText } from "../lib/ui-text.ts";
import { AnswerLinks, AnswerText } from "./answer.tsx";
import { copiedAnswer, useCopy } from "./copy.ts";
import { type Reading, useListening } from "./listen.tsx";
import { QuoteList, QuotesScope } from "./quotes.tsx";
import { RatedRow } from "./rating.tsx";
import type { RatingsOfPage } from "./ratings-state.ts";
import { TalkOffer } from "./talk-offer.tsx";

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
  place,
  turn,
  offer,
  links,
  ...shared
}: Shared & {
  /** Tells it from the other version of the turn. */
  name: "first" | "restyled";
  shown: RestyledPayload;
  place: RatedPlace;
  turn: ShownTurn;
  /** Stands between the answer and its row. */
  offer: ReactNode;
  links: ReactNode;
}) {
  const { texts, ratings, areSourcesShown, language } = shared;
  const copying = useCopy();
  const listening = useListening({
    ...shared,
    answer,
    style,
    place,
    onPress: () => {
      ratings.dismissSaved(place);
      copying.reset();
    },
  });
  return (
    <>
      <AnswerText
        id={listening.answerId}
        answer={answer}
        texts={texts}
        version={name}
        isNoted={turn.noted}
        areSourcesShown={areSourcesShown}
      />
      {offer}
      <RatedRow
        place={place}
        ratings={ratings}
        texts={texts}
        language={language}
        links={links}
        listening={listening}
        copying={copying}
        copied={copiedAnswer(answer.text, turn.answer.links)}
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
  email,
  rewrittenRef,
  ...shared
}: Shared & {
  turn: ShownTurn;
  /** The candidate's, which a gap offers to write to. */
  email: string;
  /** Takes the version in the other style. */
  rewrittenRef: Ref<HTMLElement>;
}) {
  const id = useId();
  const { answer, style, noted, restyled } = turn;
  const { areSourcesShown, language, texts } = shared;
  const isAlone = restyled === null;
  // An answer of the process mode is shown as its whole text, without the gaps by name.
  const hasGap = answer.missing.length > 0 && answer.process === null;
  /** Kept here, for the offer moves under both versions when a second one comes. */
  const [chosenDay, setChosenDay] = useState<string | null>(null);
  const isOfTalk = texts.talk !== null && restsOn(answer.sources, texts.talk.on);
  // One mail an answer: that of a talk takes the open question along.
  const mail = hasGap && !isOfTalk ? gapMail(texts.gap_mail, email, turn.question, answer.language) : null;
  const links = <AnswerLinks answer={answer} mail={mail} />;
  const offer =
    texts.talk === null || !isOfTalk ? null : (
      <TalkOffer
        texts={texts.talk}
        email={email}
        language={answer.language}
        chosen={chosenDay}
        onChoose={setChosenDay}
        open={hasGap ? (answer.open?.join("; ") ?? turn.question) : null}
      />
    );
  // Its key is the key of a version: a rewrite in a third style takes the place of the second, and not its open field.
  const placeOf = (of: Style): RatedPlace => ({ conversationId: turn.conversationId, turn: turn.place, style: styleKey(of) });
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
              key={placeKey(placeOf(style))}
              name="first"
              shown={{ style, answer }}
              place={placeOf(style)}
              turn={turn}
              offer={isAlone ? offer : null}
              links={isAlone ? links : null}
            />
          </section>
          {restyled === null ? null : (
            <>
              <section ref={rewrittenRef} className="version" aria-labelledby={`${id}-restyled`}>
                {heading("restyled", restyled.style)}
                <Version
                  {...shared}
                  key={placeKey(placeOf(restyled.style))}
                  name="restyled"
                  shown={restyled}
                  place={placeOf(restyled.style)}
                  turn={turn}
                  offer={null}
                  links={null}
                />
              </section>
              <div className="shared" lang={answer.language}>
                <p className="aside">
                  {uiText[restyled.answer.text === answer.text ? "same_words" : "same_facts"][answer.language]}
                </p>
                {offer}
                {links}
              </div>
            </>
          )}
        </div>
      </div>
      {areSourcesShown ? <QuoteList answer={answer} texts={texts} heading="h3" isFoldable /> : null}
    </QuotesScope>
  );
}
