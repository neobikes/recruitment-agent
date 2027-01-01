import "server-only";
import { isConversationId, refusalOf, refused, type Refused, withConversation } from "./conversation.ts";
import { store } from "./store.ts";

// A visitor deletes a conversation before its own end. Nothing brings it back.

export type DeleteOutcome = { ok: true } | Refused;

async function remove(id: string, recipient: string, isAskedHere: boolean): Promise<DeleteOutcome> {
  if (isAskedHere) {
    const outcome = await withConversation<DeleteOutcome>(id, recipient, async (conversation) => {
      await store().deleteConversation(conversation);
      return { ok: true };
    });
    if (outcome.ok || outcome.code !== "conversation_not_found") return outcome;
  }
  if (!isConversationId(id)) return refused("conversation_not_found");
  // One that has ended, or that an earlier press deleted, is what was asked for, and the browser's cookie of it is gone too:
  // another tab may still list it. One of another browser or recipient is not there.
  return (await store().loadConversation(id)) === null ? { ok: true } : refused("conversation_not_found");
}

/**
 * `isAskedHere` tells whether the conversation was asked in the browser that sends the request: only that one deletes it. This
 * stops a slip, and an id read off the page where a company reads its conversations; it is no security, for the cookie that
 * tells it is not signed.
 */
export async function deleteTalk(id: string, recipient: string, isAskedHere: boolean): Promise<DeleteOutcome> {
  try {
    return await remove(id, recipient, isAskedHere);
  } catch (error) {
    return refusalOf(error);
  }
}
