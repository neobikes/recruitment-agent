import type { Metadata } from "next";
import { candidate } from "../../candidate/index.ts";
import { photo as portrait } from "../../candidate/photo.ts";
import { AgentAccess } from "../../components/agent-access.tsx";
import { ArrowLink } from "../../components/arrow-link.tsx";
import { Door } from "../../components/door.tsx";
import { LanguageSwitch } from "../../components/language-switch.tsx";
import { screenLanguage } from "../../components/screen-language.ts";
import { formatDate } from "../../lib/format.ts";
import { type PageLink, pageLink, pageRecipient } from "../../lib/page-session.ts";
import { StoreUnavailable } from "../../lib/store.ts";
import type { Language } from "../../lib/types.ts";
import { accessCommands, uiText } from "../../lib/ui-text.ts";

const { profile, texts } = candidate;

export async function generateMetadata(): Promise<Metadata> {
  return { title: uiText.for_agent[await screenLanguage()] };
}

/** The browser's link, or without one its session. Null when the store does not answer. */
async function visitor() {
  try {
    const link = await pageLink();
    return { link, session: link.state === "none" ? await pageRecipient() : null };
  } catch (error) {
    if (error instanceof StoreUnavailable) return null;
    throw error;
  }
}

function readySentence({ remaining, expiresAt }: Extract<PageLink, { state: "ready" }>, language: Language): string {
  return texts.agent_states[remaining === 1 ? "ready_once" : "ready"][language]
    .replace("{n}", String(remaining))
    .replace("{date}", formatDate(new Date(expiresAt * 1000).toISOString(), language));
}

function Access({ link, language }: { link: PageLink; language: Language }) {
  const { used_up, expired, token_session } = texts.agent_states;
  if (link.state === "none") return <p>{token_session[language]}</p>;
  const { header, curl, claudeCode } = accessCommands(profile, texts.door_example[language].question);
  const { access_ended, quota, paused, write_to } = texts;
  return (
    <AgentAccess
      state={link.state === "ready" ? "ready" : "ended"}
      sentence={link.state === "ready" ? readySentence(link, language) : texts.agent_states[link.state][language]}
      endedSentences={{ used_up: used_up[language], expired: expired[language] }}
      commands={[`${profile.siteUrl}/api/chat\n${header}`, curl, claudeCode].join("\n\n")}
      texts={{ access_ended, quota, paused, write_to }}
      email={profile.email}
      language={language}
    />
  );
}

/** „Dla agenta”: the token for a program. */
export default async function AgentPage() {
  const [language, who] = await Promise.all([screenLanguage(), visitor()]);
  const docs = profile.links.find(({ id }) => id === "docs");
  if (who?.session && who.session.state !== "ok") {
    const photo = { src: portrait.src, width: portrait.width, height: portrait.height, alt: profile.name };
    return (
      <Door ended={who.session.state === "ended"} profile={profile} texts={texts} photo={photo} language={language} />
    );
  }
  return (
    <main className="plain-page">
      <header className="view-top">
        <ArrowLink to="back" href="/">
          {uiText.back_to_chat[language]}
        </ArrowLink>
        <LanguageSwitch language={language} />
      </header>
      <h1>{uiText.for_agent[language]}</h1>
      {who === null ? (
        <>
          <p className="error" role="alert">
            {uiText.errors.try_later[language]}
          </p>
          <a className="filled" href="/agent">
            {uiText.retry[language]}
          </a>
        </>
      ) : (
        <Access link={who.link} language={language} />
      )}
      <p>{texts.agent_data[language]}</p>
      {docs === undefined ? null : (
        <a className="tall-link" href="/docs">
          {docs.label[language]}
        </a>
      )}
    </main>
  );
}
