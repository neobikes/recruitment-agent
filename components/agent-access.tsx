"use client";

import { useState } from "react";
import styles from "../app/agent/agent.module.css";
import type { AccessTexts, Language, Localized } from "../lib/types.ts";
import { TOKEN_PLACE, uiText } from "../lib/ui-text.ts";
import { errorAction, errorText, NO_ANSWER, readError, type RequestError } from "./error-text.ts";

/** What `POST /api/token` answers. */
type TokenAnswer = { state: "revealed"; agent_token: string } | { state: "used_up" | "expired" };

type View = { state: "ready" | "ended" } | { state: "ended_since"; why: "used_up" | "expired" } | { state: "revealed"; token: string };

/** The token of the browser's link, behind a button: each showing of it is counted. */
export function AgentAccess({
  state,
  sentence,
  endedSentences,
  commands,
  texts,
  email,
  language,
}: {
  state: "ready" | "ended";
  /** What the link can still give, or why it gives nothing. */
  sentence: string;
  /** For a link that ends between the page and the press. */
  endedSentences: Record<"used_up" | "expired", string>;
  /** What is shown and copied, with `TOKEN_PLACE` where the token goes. */
  commands: string;
  texts: AccessTexts & { write_to: Localized };
  email: string;
  language: Language;
}) {
  const [view, setView] = useState<View>({ state });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RequestError | null>(null);
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");

  async function reveal() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/token", { method: "POST" });
      if (!response.ok) {
        setError(await readError(response));
        return;
      }
      const answer = (await response.json()) as TokenAnswer;
      setView(
        answer.state === "revealed"
          ? { state: "revealed", token: answer.agent_token }
          : { state: "ended_since", why: answer.state },
      );
    } catch {
      setError(NO_ANSWER);
    } finally {
      setBusy(false);
    }
  }

  async function copyAll(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
  }

  if (view.state === "revealed") {
    const text = commands.replaceAll(TOKEN_PLACE, view.token);
    return (
      <>
        <pre className={styles.access}>{text}</pre>
        <div className="copy-row">
          {/* The button that was pressed is gone, so the focus goes to the next one. */}
          <button type="button" className="filled" autoFocus onClick={() => void copyAll(text)}>
            {uiText.copy_all[language]}
          </button>
          <span role="status">
            {copy === "idle" ? null : uiText[copy === "copied" ? "copied" : "copy_failed"][language]}
          </span>
        </div>
      </>
    );
  }

  const mayShow = view.state === "ready" && (error === null || errorAction(error.code) === "retry");
  return (
    <>
      <p role="status">{view.state === "ended_since" ? endedSentences[view.why] : sentence}</p>
      {error === null ? null : (
        <p className="error" role="alert">
          {errorText(error, texts, language)}
        </p>
      )}
      {mayShow ? (
        <button type="button" className="filled" disabled={busy} onClick={() => void reveal()}>
          {uiText.show_token[language]}
        </button>
      ) : (
        <a className="filled" href={`mailto:${email}`}>
          {texts.write_to[language]}
        </a>
      )}
    </>
  );
}
