// The rows of a browser's list of its own conversations. Pure: the chat, a client component, adds to it.

/** More than a row ever shows. */
const TITLE_CHARS = 80;

/** A question as the title of its conversation: one line, cut. */
export function talkTitle(question: string): string {
  return [...question.trim().replace(/\s+/g, " ")].slice(0, TITLE_CHARS).join("");
}

/** The address that opens a conversation in the chat; without one the chat opens the last. */
export function talkAddress(id: string | null): string {
  return id === null ? "/" : `/?c=${id}`;
}
