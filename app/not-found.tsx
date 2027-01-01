import type { Metadata } from "next";
import { ArrowLink } from "../components/arrow-link.tsx";
import { LanguageSwitch } from "../components/language-switch.tsx";
import { screenLanguage } from "../components/screen-language.ts";
import { uiText } from "../lib/ui-text.ts";

export async function generateMetadata(): Promise<Metadata> {
  return { title: uiText.no_such_page[await screenLanguage()] };
}

export default async function NotFound() {
  const language = await screenLanguage();
  return (
    <main className="plain-page">
      <header className="view-top">
        <h1>{uiText.no_such_page[language]}</h1>
        <LanguageSwitch language={language} />
      </header>
      <ArrowLink to="back" href="/">
        {uiText.back_to_chat[language]}
      </ArrowLink>
    </main>
  );
}
