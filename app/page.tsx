import type { Metadata } from "next";
import { cookies } from "next/headers";
import { candidate } from "../candidate/index.ts";
import { photo as portrait } from "../candidate/photo.ts";
import { Chat, type ChatProps, type StoredConversation } from "../components/chat.tsx";
import { Door } from "../components/door.tsx";
import { LanguageSwitch } from "../components/language-switch.tsx";
import { screenLanguage } from "../components/screen-language.ts";
import { nowS } from "../lib/auth.ts";
import { browserTalks } from "../lib/browser-talks.ts";
import { isConversationId } from "../lib/conversation.ts";
import { pageRecipient } from "../lib/page-session.ts";
import { placesOf } from "../lib/ratings.ts";
import { store, StoreUnavailable } from "../lib/store.ts";
import { talkAddress } from "../lib/talk.ts";
import type { ChatTexts, Conversation, Photo } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { isWinter } from "../lib/winter.ts";

export async function generateMetadata(): Promise<Metadata> {
  return { title: candidate.texts.title[await screenLanguage()] };
}

/** A conversation as the chat shows it. */
async function shown(conversation: Conversation): Promise<StoredConversation> {
  const { id } = conversation;
  return {
    id,
    turns: conversation.turns.map(({ question, answer, style, mind, restyled }, place) => {
      const last = restyled.at(-1);
      return {
        conversationId: id,
        place,
        question,
        answer,
        style,
        noted: mind !== null,
        // Without its cost, which the chat does not show.
        restyled: last === undefined ? null : { style: last.style, answer: last.answer },
      };
    }),
    ratings: await store().loadRatings(placesOf(conversation)),
  };
}

/** What the browser keeps; `wanted` is the conversation of the address, null when it names none. */
async function conversations(
  recipient: string,
  wanted: string | null,
): Promise<Pick<ChatProps, "talks" | "stored" | "missing">> {
  const { talks, opened, isUnreadable } = await browserTalks(recipient, (await cookies()).getAll(), wanted);
  return {
    talks,
    stored: opened === null ? null : await shown(opened),
    missing: wanted === null || opened !== null ? null : isUnreadable ? "unreadable" : "elsewhere",
  };
}

/** Null when the store does not answer. */
async function visitor(wanted: string | null) {
  try {
    const session = await pageRecipient();
    if (session.state !== "ok") return { signedIn: false as const, ended: session.state === "ended" };
    return { signedIn: true as const, kept: await conversations(session.recipient, wanted) };
  } catch (error) {
    if (error instanceof StoreUnavailable) return null;
    throw error;
  }
}

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const { profile, texts } = candidate;
  const photo: Photo = { src: portrait.src, width: portrait.width, height: portrait.height, alt: profile.name };
  const { c } = await searchParams;
  const wanted = typeof c === "string" && c !== "" ? c : null;
  const [language, who] = await Promise.all([screenLanguage(), visitor(wanted)]);

  if (who === null) {
    return (
      <main className="plain-page">
        <header className="view-top">
          <h1>{texts.title[language]}</h1>
          <LanguageSwitch language={language} />
        </header>
        <p className="error" role="alert">
          {uiText.errors.try_later[language]}
        </p>
        <a className="filled" href={talkAddress(wanted !== null && isConversationId(wanted) ? wanted : null)}>
          {uiText.retry[language]}
        </a>
      </main>
    );
  }
  if (!who.signedIn) {
    return <Door ended={who.ended} profile={profile} texts={texts} photo={photo} language={language} />;
  }

  // Named one by one: what stands here goes to the browser.
  const chatTexts: ChatTexts = {
    title: texts.title,
    hello: texts.hello,
    greeting: texts.greeting,
    who_reads: texts.who_reads,
    mind_data: texts.mind_data,
    starters: texts.starters,
    placeholder: texts.placeholder,
    waiting_chat: texts.waiting_chat,
    estimate_label: texts.estimate_label,
    write_to: texts.write_to,
    comment_notice: texts.comment_notice,
    earlier_version: texts.earlier_version,
    mind_proof: texts.mind_proof,
    translated: texts.translated,
    topics: candidate.topics.map(({ id, question }) => ({ id, question })),
    note_title: texts.note_title,
    note_to_ask: texts.note_to_ask,
    delete_lead: texts.delete_lead,
    gap_mail: texts.gap_mail,
    talk: texts.talk,
    job_ad: candidate.jobAd === null ? null : { menu: candidate.jobAd.menu, invitation: candidate.jobAd.invitation },
    access_ended: texts.access_ended,
    quota: texts.quota,
    paused: texts.paused,
  };
  return (
    <Chat
      language={language}
      {...who.kept}
      isWinter={isWinter(profile.winterUntil, nowS())}
      texts={chatTexts}
      photo={photo}
      email={profile.email}
      menuLinks={profile.links.filter(({ menuLabel }) => menuLabel !== undefined)}
    />
  );
}
