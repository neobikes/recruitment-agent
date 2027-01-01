import "server-only";
import { CONVERSATION_COOKIE, TALK_COOKIE_PREFIX } from "./auth.ts";
import { isConversationId } from "./conversation.ts";
import { saidTurn } from "./search.ts";
import { store } from "./store.ts";
import { talkTitle } from "./talk.ts";
import type { Conversation, SaidTurn, Talk, Turn } from "./types.ts";

// The conversations of one browser. Its cookies alone say which: other people with the same link would otherwise read
// what a colleague asked.

export interface BrowserTalks {
  /** The one asked in last comes first. */
  talks: Talk[];
  /** Null when there is none to open, or when `wanted` is gone, of another browser, made up or unreadable. */
  opened: Conversation | null;
  /** Only when `wanted` is a conversation of this browser whose record cannot be read. */
  isUnreadable?: true;
}

function said({ question, answer, restyled }: Turn, place: number): SaidTurn {
  return saidTurn(place, question, [answer, ...restyled.slice(-1).map((version) => version.answer)]);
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
  const { conversations, unreadable } = await store().loadConversations(ids);
  const own = conversations.filter((conversation) => conversation.recipient === recipient);
  const talks = own
    .filter(({ id }) => listed.has(id))
    .map(({ id, turns }) => ({
      id,
      title: talkTitle(turns[0].question),
      at: turns[turns.length - 1].at,
      turns: turns.map(said),
    }))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const opened = own.find(({ id }) => id === (wanted ?? last)) ?? null;
  return wanted !== null && unreadable.includes(wanted) ? { talks, opened, isUnreadable: true } : { talks, opened };
}
