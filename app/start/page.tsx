import type { Metadata } from "next";
import { candidate } from "../../candidate/index.ts";
import { screenLanguage } from "../../components/screen-language.ts";
import { SignIn } from "../../components/sign-in.tsx";
import { uiText } from "../../lib/ui-text.ts";

export async function generateMetadata(): Promise<Metadata> {
  return { title: candidate.texts.title[await screenLanguage()] };
}

/** Where the link of the e-mail leads; its code stands after #, which a browser never sends to a server. */
export default async function StartPage() {
  const language = await screenLanguage();
  const { profile, texts } = candidate;
  const { access_ended, quota, paused, link_expired, write_to } = texts;
  return (
    <main className="plain-page">
      <h1>{texts.title[language]}</h1>
      <SignIn texts={{ access_ended, quota, paused, link_expired, write_to }} email={profile.email} language={language} />
      <details>
        <summary>{uiText.program_heading[language]}</summary>
        <p>{uiText.program_recipe[language]}</p>
      </details>
    </main>
  );
}
