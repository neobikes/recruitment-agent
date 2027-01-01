"use client";

import { addToDraft } from "../../components/draft.ts";
import { Icon } from "../../components/icons.tsx";
import type { Language } from "../../lib/types.ts";
import { uiText } from "../../lib/ui-text.ts";

/** Opens the chat of this tab with the question in its field; the visitor sends it. */
export function AskButton({ question, language }: { question: string; language: Language }) {
  return (
    <button
      type="button"
      className="small-link"
      onClick={() => {
        addToDraft(question);
        window.location.assign("/");
      }}
    >
      {uiText.ask[language]} {question}
      <Icon name="forward" size={16} />
    </button>
  );
}
