import { PLAIN } from "./style.ts";
import type { MindNote, Style } from "./types.ts";

// How the visitor wants the answers of one conversation, and what of it goes along to another one. Pure.

export interface MannerState {
  style: Style;
  /** The note in force. */
  note: MindNote | null;
  /** What stands in the panel, in force or not. */
  draft: MindNote;
  /** Whether the note in force came over from another conversation. */
  isCarried: boolean;
}

export const NOTHING_SET: MannerState = {
  style: PLAIN,
  note: null,
  draft: { text: "", repeat: "always" },
  isCarried: false,
};

/** What a new or another conversation begins with after one that had `state`. */
export function carried({ style, note }: MannerState): MannerState {
  return note?.repeat === "always" ? { style, note, draft: note, isCarried: true } : { ...NOTHING_SET, style };
}
