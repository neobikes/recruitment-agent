import "server-only";
import { CONVERSATION_COOKIE, TALK_COOKIE_PREFIX } from "./auth.ts";
import { isConversationId } from "./conversation.ts";
import { store } from "./store.ts";
import { talkTitle } from "./talk.ts";
import type { Conversation, Talk } from "./types.ts";

// The conversations of one browser. Its cookies alone say which: other people with the same link would otherwise read
// what a colleague asked.

export interface BrowserTalks {
  /** The one asked in last comes first. */
  talks: Talk[];
  /** Null when there is none to open, or when `wanted` is gone, of another browser or made up. */
  opened: Conversation | null;
}

/** `wanted` is the conversation of the address; null opens the one the browser asked in last. */
export async function browserTalks(
  recipient: string,
  cookies: readonly { name: string; value: string }[],
  wanted: string | null,
): Promise<BrowserTalks> {
  const listed = new Set(
    cookies.flatMap(({ name }) => (name.startsWith(TALK_COOKIE_PREFIX) ? [name.slice(TALK_COOKIE_PREFIX.length)] : [])),
  );
  const last = cookies.find(({ name }) => name === CONVERSATION_COOKIE)?.value ?? null;
  const ids = [...new Set(last === null ? listed : [...listed, last])].filter(isConversationId);
  const own = (await store().loadConversations(ids)).filter((conversation) => conversation.recipient === recipient);
  const talks = own
    .filter(({ id }) => listed.has(id))
    .map(({ id, turns }) => ({ id, title: talkTitle(turns[0].question), at: turns[turns.length - 1].at }))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return { talks, opened: own.find(({ id }) => id === (wanted ?? last)) ?? null };
}
