import type { AccessTexts, CandidateTexts, Language, Photo, Profile } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { LanguageSwitch } from "./language-switch.tsx";
import { Portrait } from "./photo.tsx";
import { TokenForm } from "./token-form.tsx";

/** What whoever has no session sees; `ended` says that there was one. */
export function Door({
  ended,
  profile,
  texts,
  photo,
  language,
}: {
  ended: boolean;
  profile: Profile;
  texts: CandidateTexts;
  photo: Photo;
  language: Language;
}) {
  const { question, answer, missing } = texts.door_example[language];
  const docs = profile.links.find(({ id }) => id === "docs");
  // The form runs in the browser, so it gets its own texts alone.
  const accessTexts: AccessTexts = { access_ended: texts.access_ended, quota: texts.quota, paused: texts.paused };
  return (
    <main className="plain-page" lang={language}>
      <header className="view-top">
        <Portrait photo={photo} />
        <LanguageSwitch language={language} />
      </header>
      <h1>{texts.title[language]}</h1>
      {ended ? <p className="error">{texts.access_ended[language]}</p> : null}
      <p>{texts.door_lead[language]}</p>
      <div className="example">
        <p className="question">{question}</p>
        <div className="answer">
          <div className="facts">
            <p>{answer}</p>
          </div>
          <p>{missing}</p>
        </div>
      </div>
      <p>{uiText.door_link[language]}</p>
      <TokenForm opens="recipient" texts={accessTexts} language={language} />
      <p className="page-links">
        <a href={`mailto:${profile.email}`}>{texts.write_to[language]}</a>
        {docs === undefined ? null : <a href="/docs">{docs.label[language]}</a>}
      </p>
    </main>
  );
}
