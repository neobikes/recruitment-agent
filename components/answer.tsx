import { partName, WHOLE_TEXT } from "../lib/speech.ts";
import type { Answer, AnswerTexts } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { Icon } from "./icons.tsx";
import { NewTabLink } from "./new-tab-link.tsx";
import { QuotedText } from "./quotes.tsx";

/** The links of an answer, whose labels are in its language. */
export function AnswerLinks({ answer: { links, language } }: { answer: Answer }) {
  if (links.length === 0) return null;
  return (
    <div className="answer-links" lang={language}>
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
  answer: { language, points, estimates, missing, notices, grounds, process, text },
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
  return (
    <div id={id} className="answer" lang={language}>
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
      {notices.map((notice, index) => (
        <p key={notice} data-part={partName("notices", index)}>
          {notice}
        </p>
      ))}
      {isNoted && areSourcesShown && points.length + estimates.length > 0 ? (
        <p className="aside">{texts.mind_proof[language]}</p>
      ) : null}
    </div>
  );
}
