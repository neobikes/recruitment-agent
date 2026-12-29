import type { SessionKind } from "../lib/types.ts";
import { NO_ANSWER, readError, type RequestError } from "./error-text.ts";

/** Where each kind of session leads. */
export const PAGE_OF: Record<SessionKind, string> = { recipient: "/", owner: "/panel", view: "/view" };

/** Signs the browser in; returns what it opened, or why it opened nothing. */
export async function openSession(credential: { token: string } | { code: string }): Promise<SessionKind | RequestError> {
  try {
    const response = await fetch("/api/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(credential),
    });
    if (!response.ok) return await readError(response);
    return ((await response.json()) as { kind: SessionKind }).kind;
  } catch {
    return NO_ANSWER;
  }
}
