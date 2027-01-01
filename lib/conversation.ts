import "server-only";
import type { AgentErrorCode, ErrorDetails } from "./errors.ts";
import { CONVERSATION_TTL_S } from "./limits.ts";
import { AgentPaused, UpstreamFailed } from "./model.ts";
import { store, StoreUnavailable } from "./store.ts";
import type { Conversation } from "./types.ts";

// What a turn and a rewrite share: a stored conversation held by one of them at a time, and how each says no.

export interface Refused extends ErrorDetails {
  ok: false;
  code: AgentErrorCode;
}

export function refused(code: AgentErrorCode): Refused {
  return { ok: false, code };
}

/** What a failure of the model or of the store is to whoever asked; any other error is thrown on. */
export function refusalOf(error: unknown): Refused {
  if (error instanceof AgentPaused) return refused("agent_paused");
  if (error instanceof UpstreamFailed) return refused("upstream_error");
  if (error instanceof StoreUnavailable) return refused("service_unavailable");
  throw error;
}

/** Begins to measure an answer; what it returns gives the seconds since, to a tenth. */
export function stopwatch(): () => number {
  const beganMs = performance.now();
  return () => Math.round((performance.now() - beganMs) / 100) / 10;
}

const CONVERSATION_ID = /^c_[A-Za-z0-9_-]{22}$/;

export function newConversationId(): string {
  return `c_${Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64url")}`;
}

/** Whether `text` has the form of an id; there may be no such conversation. */
export function isConversationId(text: string): boolean {
  return CONVERSATION_ID.test(text);
}

/** The end of a conversation in Unix seconds: what belongs to it ends no later. */
export function conversationEndS({ createdAt }: Pick<Conversation, "createdAt">): number {
  return Math.floor(Date.parse(createdAt) / 1000) + CONVERSATION_TTL_S;
}

/** The recipient's own conversation; one of another recipient is not there. */
export async function ownConversation(id: string, recipient: string): Promise<Conversation | null> {
  if (!isConversationId(id)) return null;
  const conversation = await store().loadConversation(id);
  return conversation?.recipient === recipient ? conversation : null;
}

/** Runs `use` on the recipient's own conversation, which nothing else changes meanwhile: the lock comes before the read. */
export async function withConversation<T>(
  id: string,
  recipient: string,
  use: (conversation: Conversation) => Promise<T>,
): Promise<T | Refused> {
  if (!isConversationId(id)) return refused("conversation_not_found");
  if (!(await store().lockConversation(id))) return refused("conversation_busy");
  try {
    const conversation = await ownConversation(id, recipient);
    return conversation === null ? refused("conversation_not_found") : await use(conversation);
  } finally {
    // A lock that cannot be released ends by itself; it must not turn a finished answer into an error.
    await store()
      .unlockConversation(id)
      .catch((error: unknown) => {
        if (!(error instanceof StoreUnavailable)) throw error;
      });
  }
}
