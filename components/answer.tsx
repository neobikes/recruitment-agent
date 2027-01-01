import type { MailLink } from "../lib/mail-link.ts";
import { partName, WHOLE_TEXT } from "../lib/speech.ts";
import type { Answer, AnswerTexts } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { Icon } from "./icons.tsx";
import { NewTabLink } from "./new-tab-link.tsx";
import { QuotedText } from "./quotes.tsx";

/** The links of an answer, whose labels are in its language. */
export function AnswerLinks({
  answer: { links, language },
  mail = null,
}: {
  answer: Answer;
  /** A ready mail, which stands first. */
  mail?: MailLink | null;
}) {
  if (mail === null && links.length === 0) return null;
  return (
    <div className="answer-links" lang={language}>
      {mail === null ? null : (
        <a className="outlined" href={mail.href}>
          <Icon name="mail" size={16} />
          {mail.label}
        </a>
      )}
      {links.map(({ url, label }) => (
        <NewTabLink key={url} className="outlined" href={url} language={language}>
          <Icon name="out" size={16} />
          {label}
        </NewTabLink>
      ))}
    </div>
  );
}

/**
 * The words of an answer, inside the `QuotesScope` of its turn; one of the process mode, which only earlier versions had,
 * from its whole text. Its labels are in its own language, not in the screen's. Each paragraph that is read aloud carries the
 * name of its part, by which `reading-mark.ts` finds it.
 */
export function AnswerText({
  answer,
  texts,
  version,
  isNoted,
  areSourcesShown,
  id,
}: {
  answer: Answer;
  texts: AnswerTexts;
  /** Names it among the versions of its turn. */
  version: string;
  /** It was given with a note of the visitor's. */
  isNoted: boolean;
  /** With them go the numbers. */
  areSourcesShown: boolean;
  id?: string;
}) {
  const { language, opening, points, estimates, missing, notices, question_back, order, grounds, process, text } = answer;
  if (process !== null) {
    return (
      <div id={id} className="answer" lang={language}>
        <p data-part={WHOLE_TEXT}>{text}</p>
      </div>
    );
  }
  const quoted = (kind: "points" | "estimates", index: number, part: string) => (
    <QuotedText
      text={part}
      sources={grounds === null || !areSourcesShown ? [] : grounds[kind][index]}
      place={`${version}-${kind}-${index}`}
      language={language}
    />
  );
  const sentences = (kind: "opening" | "notices", said: readonly string[]) =>
    said.map((sentence, index) => (
      <p key={sentence} data-part={partName(kind, index)}>
        {sentence}
      </p>
    ));
  const byKind = (
    <>
      {points.length === 0 ? null : (
        <div className="facts">
          {points.map((point, index) => (
            <p key={point} data-part={partName("points", index)}>
              {quoted("points", index, point)}
            </p>
          ))}
        </div>
      )}
      {estimates.length === 0 ? null : (
        <div className="estimate">
          <p className="label" data-part={partName("estimates", "label")}>
            {texts.estimate_label[language]}
          </p>
          {estimates.map((estimate, index) => (
            <p key={estimate} data-part={partName("estimates", index)}>
              {quoted("estimates", index, estimate)}
            </p>
          ))}
        </div>
      )}
      {missing.length === 0 ? null : (
        <div className="gaps">
          <p className="label" data-part={partName("missing", "label")}>
            {uiText.missing_heading[language]}
          </p>
          {missing.map((gap, index) => (
            <p key={gap} data-part={partName("missing", index)}>
              {gap}
            </p>
          ))}
        </div>
      )}
    </>
  );
  const listed = (
    <div className="facts">
      {order?.map(({ kind, index }) => (
        <p key={`${kind}-${index}`} data-part={partName(kind, index)}>
          {kind === "missing" ? missing[index] : quoted(kind, index, answer[kind][index])}
          {kind === "estimates" ? <span className="label"> ({texts.estimate_label[language]})</span> : null}
        </p>
      ))}
    </div>
  );
  return (
    <div id={id} className="answer" lang={language}>
      {sentences("opening", opening)}
      {order === null ? byKind : listed}
      {sentences("notices", notices)}
      {question_back === null ? null : <p data-part={partName("question_back", 0)}>{question_back}</p>}
      {isNoted && areSourcesShown && points.length + estimates.length > 0 ? (
        <p className="aside">{texts.mind_proof[language]}</p>
      ) : null}
    </div>
  );
}
