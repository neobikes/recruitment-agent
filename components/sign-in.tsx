"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AccessTexts, CandidateTexts, Language, SessionKind } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { errorText, type RequestError } from "./error-text.ts";
import { openSession, PAGE_OF } from "./session.ts";

type SignInTexts = AccessTexts & Pick<CandidateTexts, "link_expired" | "view_title" | "write_to">;
type Failure = "wrong" | "expired" | RequestError;

/** `waiting`: a link of a view, which nothing but a press opens: a program that follows the links of a mail does not get in. */
type Phase = { state: "opening" } | { state: "waiting" } | { state: "failed"; failure: Failure; afterPress: boolean };

type Opened = { kind: SessionKind } | { failure: Failure };

/** What stands after # in the address. */
function credentialOfPage(): string {
  return window.location.hash.slice(1).trim();
}

/** Signs the browser in with what stands after # in the link: a code, or the owner's token. */
async function signIn(credential: string): Promise<Opened> {
  if (credential === "") return { failure: "wrong" };
  const opened = await openSession(credential.startsWith("own_") ? { token: credential } : { code: credential });
  if (typeof opened === "string") return { kind: opened };
  if (opened.code === "invalid_credential") return { failure: "wrong" };
  return { failure: opened.code === "expired_credential" ? "expired" : opened };
}

function failureText(failure: Failure, texts: SignInTexts, language: Language): string {
  if (failure === "wrong") return uiText.link_wrong[language];
  if (failure === "expired") return texts.link_expired[language];
  return errorText(failure, texts, language);
}

export function SignIn({
  texts,
  email,
  language,
}: {
  texts: SignInTexts;
  email: string;
  language: Language;
}) {
  const [phase, setPhase] = useState<Phase>({ state: "opening" });
  /** The attempt whose result counts: a link opened meanwhile, or a page left, makes an earlier one void. */
  const current = useRef(0);

  const open = useCallback(async (afterPress: boolean) => {
    const attempt = (current.current += 1);
    setPhase({ state: "opening" });
    const result = await signIn(credentialOfPage());
    if (attempt !== current.current) return;
    // `replace` keeps the code out of the history, and a whole load renders the page with the new session.
    if ("kind" in result) window.location.replace(PAGE_OF[result.kind]);
    else setPhase({ state: "failed", failure: result.failure, afterPress });
  }, []);

  useEffect(() => {
    const begin = () => {
      if (!credentialOfPage().startsWith("v_")) {
        void open(false);
        return;
      }
      current.current += 1;
      setPhase({ state: "waiting" });
    };
    begin();
    // Another link opened in this tab changes only what stands after #, which loads no page.
    window.addEventListener("hashchange", begin);
    return () => {
      current.current += 1;
      window.removeEventListener("hashchange", begin);
    };
  }, [open]);

  if (phase.state === "opening") return <p role="status">{uiText.opening[language]}</p>;
  if (phase.state === "waiting") {
    return (
      <>
        <h2>{texts.view_title[language]}</h2>
        <button type="button" className="filled" onClick={() => void open(true)}>
          {uiText.open_view[language]}
        </button>
      </>
    );
  }
  const { failure, afterPress } = phase;
  /** The button that was pressed is gone, so the focus goes to what can be done next. */
  const focused = (next: HTMLElement | null) => {
    if (afterPress) next?.focus();
  };
  // Every other refusal is about the link or the access, where a second try gives the same.
  const mayPass = typeof failure === "object" && failure.code !== "revoked_credential";
  return (
    <div role="alert">
      <p className="error">{failureText(failure, texts, language)}</p>
      {mayPass ? (
        <button ref={focused} type="button" className="filled" onClick={() => window.location.reload()}>
          {uiText.retry[language]}
        </button>
      ) : (
        <>
          <a ref={focused} className="filled" href={`mailto:${email}`}>
            {texts.write_to[language]}
          </a>
          {/* In plain words too: without a mail program the button does nothing. */}
          <p>{email}</p>
        </>
      )}
    </div>
  );
}
