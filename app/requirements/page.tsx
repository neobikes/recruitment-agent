import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { candidate } from "../../candidate/index.ts";
import { photo as portrait } from "../../candidate/photo.ts";
import { ArrowLink } from "../../components/arrow-link.tsx";
import { Door } from "../../components/door.tsx";
import { LanguageSwitch } from "../../components/language-switch.tsx";
import { NewTabLink } from "../../components/new-tab-link.tsx";
import { screenLanguage } from "../../components/screen-language.ts";
import { careerScale } from "../../lib/career.ts";
import { warsawDay } from "../../lib/limits.ts";
import { type PageRecipient, pageRecipient } from "../../lib/page-session.ts";
import { byState, quotesOf } from "../../lib/requirements.ts";
import { StoreUnavailable } from "../../lib/store.ts";
import type { JobAd, Language, Requirement } from "../../lib/types.ts";
import { uiText } from "../../lib/ui-text.ts";
import { AskButton } from "./ask-button.tsx";
import { Career } from "./career.tsx";
import { PageTalk } from "./page-talk.tsx";
import { Proofs } from "./proofs.tsx";
import styles from "./requirements.module.css";

const { profile, texts, fragments, jobAd } = candidate;
const CAREER = "career";

export async function generateMetadata(): Promise<Metadata> {
  return jobAd === null ? {} : { title: jobAd.title[await screenLanguage()] };
}

/** Null when the store does not answer. */
async function visitor(): Promise<PageRecipient | null> {
  try {
    return await pageRecipient();
  } catch (error) {
    if (error instanceof StoreUnavailable) return null;
    throw error;
  }
}

const idOf = (place: number) => `r${place + 1}`;

function Result({ ad, language }: { ad: JobAd; language: Language }) {
  return (
    <ul className={styles.result}>
      {byState(ad.requirements).map(({ state, places }) => (
        <li key={state}>
          <strong>
            {ad.state_names[state][language]} {places.length}
          </strong>
          <span>
            {places.map((place) => (
              <a key={place} href={`#${idOf(place)}`}>
                {ad.requirements[place].short[language]}
              </a>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Row({ ad, place, language }: { ad: JobAd; place: number; language: Language }) {
  const { state, words, says, onPage, lines, ask }: Requirement = ad.requirements[place];
  return (
    <li id={idOf(place)} className={styles.row}>
      <h3>
        <span className={`${styles.state} ${styles[state]}`}>
          {ad.state_names[state][language]}
          <span className="visually-hidden">: </span>
        </span>
        <span>{words[language]}</span>
      </h3>
      <div className={styles.says}>
        <p>
          {says[language]}
          {onPage === undefined ? null : ` ${onPage[language]}`}
        </p>
        {ask === null ? (
          <a className="tall-link" href={`#${CAREER}`}>
            {ad.career.heading[language]}
          </a>
        ) : (
          <AskButton question={ask[language]} language={language} />
        )}
      </div>
      <Proofs quotes={quotesOf(fragments, lines, language)} language={language} />
    </li>
  );
}

function Content({ ad, language }: { ad: JobAd; language: Language }) {
  const { title, source, honesty, road, groups, requirements, closing, career } = ad;
  return (
    <>
      <h1>{title[language]}</h1>
      <p className={styles.source}>
        <NewTabLink className="tall-link" href={source.url[language]} language={language}>
          {source.label[language]}
        </NewTabLink>
      </p>
      <Result ad={ad} language={language} />
      <p>{honesty[language]}</p>
      <p>{quotesOf(fragments, [road], language)}</p>
      {language === "en" ? <p className="aside">{ad.translated}</p> : null}
      {texts.talk === null ? null : <PageTalk texts={texts.talk} email={profile.email} language={language} served={warsawDay(new Date())} />}
      {(["must", "nice"] as const).map((group) => (
        <section key={group} className={styles.group}>
          <h2>{groups[group][language]}</h2>
          <ol>
            {requirements.flatMap((each, place) => (each.group === group ? <Row key={place} ad={ad} place={place} language={language} /> : []))}
          </ol>
        </section>
      ))}
      <section className={`${styles.row} ${styles.closing}`}>
        <h3>
          <span>{closing.words[language]}</span>
        </h3>
        <div className={styles.says}>
          <p>{closing.says[language]}</p>
        </div>
        <Proofs quotes={quotesOf(fragments, closing.lines, language)} language={language} />
      </section>
      <section id={CAREER} className={styles.group}>
        <h2>{career.heading[language]}</h2>
        <p className="aside" aria-hidden="true">
          {career.key[language]}
        </p>
        <Career
          entries={career.entries.map(({ what, when, lines }) => ({ what: what[language], when: when[language], quotes: quotesOf(fragments, lines, language) }))}
          scale={careerScale(career.entries, new Date())}
          language={language}
        />
      </section>
    </>
  );
}

/** The company's job ad, requirement by requirement, beside what the candidate says to each. */
export default async function RequirementsPage() {
  if (jobAd === null) notFound();
  const [language, who] = await Promise.all([screenLanguage(), visitor()]);
  if (who !== null && who.state !== "ok") {
    const photo = { src: portrait.src, width: portrait.width, height: portrait.height, alt: profile.name };
    return <Door ended={who.state === "ended"} profile={profile} texts={texts} photo={photo} language={language} />;
  }
  return (
    <main className={who === null ? "plain-page" : styles.page}>
      <header className="view-top">
        <ArrowLink to="back" href="/">
          {uiText.back_to_chat[language]}
        </ArrowLink>
        <LanguageSwitch language={language} />
      </header>
      {who === null ? (
        <>
          <h1>{jobAd.title[language]}</h1>
          <p className="error" role="alert">
            {uiText.errors.try_later[language]}
          </p>
          <a className="filled" href="/requirements">
            {uiText.retry[language]}
          </a>
        </>
      ) : (
        <Content ad={jobAd} language={language} />
      )}
    </main>
  );
}
