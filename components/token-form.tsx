"use client";

import { useId, useState, type FormEvent } from "react";
import type { AccessTexts, Language, SessionKind } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { errorText, type RequestError } from "./error-text.ts";
import { openSession, PAGE_OF } from "./session.ts";

/** `opens` is whose page it stands on: a token of that kind loads the page again, with its whole address. */
export function TokenForm({
  opens,
  texts,
  language,
}: {
  opens: SessionKind;
  texts: AccessTexts;
  language: Language;
}) {
  const fieldId = useId();
  const [token, setToken] = useState("");
  const [error, setError] = useState<RequestError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const opened = await openSession({ token: token.trim() });
    setBusy(false);
    if (typeof opened === "object") setError(opened);
    else if (opened === opens) window.location.reload();
    else window.location.assign(PAGE_OF[opened]);
  }

  return (
    <form className="token-form" onSubmit={submit}>
      <label htmlFor={fieldId}>{uiText.token_label[language]}</label>
      <input
        id={fieldId}
        name="token"
        type="text"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        value={token}
        onChange={(event) => setToken(event.target.value)}
        required
      />
      <button type="submit" className="filled" disabled={busy || token.trim() === ""}>
        {uiText.enter[language]}
      </button>
      {error === null ? null : (
        <p className="error" role="alert">
          {errorText(error, texts, language)}
        </p>
      )}
    </form>
  );
}
