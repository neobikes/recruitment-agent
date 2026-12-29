"use client";

import { useEffect, useState } from "react";
import type { AccessTexts, CandidateTexts, Language, SessionKind } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";
import { errorText, type RequestError } from "./error-text.ts";
import { openSession, PAGE_OF } from "./session.ts";

type SignInTexts = AccessTexts & Pick<CandidateTexts, "link_expired" | "write_to">;
type Failure = "wrong" | "expired" | RequestError;

type Opened = { kind: SessionKind } | { failure: Failure };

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
  const [failure, setFailure] = useState<Failure | null>(null);

  useEffect(() => {
    /** The attempt whose result counts: a link opened meanwhile, or a page left, makes an earlier one void. */
    let current = 0;
    const open = async () => {
      const attempt = (current += 1);
      setFailure(null);
      const result = await signIn(window.location.hash.slice(1).trim());
      if (attempt !== current) return;
      // `replace` keeps the code out of the history, and a whole load renders the page with the new session.
      if ("kind" in result) window.location.replace(PAGE_OF[result.kind]);
      else setFailure(result.failure);
    };
    void open();
    // Another link opened in this tab changes only what stands after #, which loads no page.
    window.addEventListener("hashchange", open);
    return () => {
      current += 1;
      window.removeEventListener("hashchange", open);
    };
  }, []);

  if (failure === null) return <p role="status">{uiText.opening[language]}</p>;
  // Every other refusal is about the link or the access, where a second try gives the same.
  const mayPass = typeof failure === "object" && failure.code !== "revoked_credential";
  return (
    <div role="alert">
      <p className="error">{failureText(failure, texts, language)}</p>
      {mayPass ? (
        <button type="button" className="filled" onClick={() => window.location.reload()}>
          {uiText.retry[language]}
        </button>
      ) : (
        <>
          <a className="filled" href={`mailto:${email}`}>
            {texts.write_to[language]}
          </a>
          {/* In plain words too: without a mail program the button does nothing. */}
          <p>{email}</p>
        </>
      )}
    </div>
  );
}
