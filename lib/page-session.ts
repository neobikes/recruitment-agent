import "server-only";
import { cookies } from "next/headers";
import { authenticateView, LINK_COOKIE, nowS, OWNER_COOKIE, SESSION_COOKIE, VIEW_COOKIE } from "./auth.ts";
import { requiredEnv } from "./env.ts";
import { store } from "./store.ts";
import { verifyHandoverCode, verifyToken, type TokenKind } from "./tokens.ts";

export type PageRecipient =
  | { state: "ok"; recipient: string; exp: number }
  | { state: "none" }
  | { state: "ended" };

export type PageLink =
  | { state: "ready"; remaining: number; expiresAt: number }
  | { state: "none" | "expired" | "used_up"; remaining: 0; expiresAt: null };

async function pageToken(
  cookieName: string,
  kind: TokenKind,
): Promise<{ state: "none" } | { state: "ended" } | { state: "ok"; id: string; exp: number }> {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token) return { state: "none" };
  const verified = verifyToken(requiredEnv("AGENT_TOKEN_SECRET"), token, nowS());
  if (!verified.ok || verified.kind !== kind) return { state: "ended" };
  if (await store().isRevoked(verified.id)) return { state: "ended" };
  return { state: "ok", id: verified.id, exp: verified.exp };
}

/** The recipient of the browser's session. Expired, revoked and invalid all read "ended". */
export async function pageRecipient(): Promise<PageRecipient> {
  const result = await pageToken(SESSION_COOKIE, "recipient");
  if (result.state !== "ok") return result;
  return { state: "ok", recipient: result.id, exp: result.exp };
}

/** The owner's id, or null when the cookie is absent, invalid, expired or revoked. */
export async function pageOwner(): Promise<string | null> {
  const result = await pageToken(OWNER_COOKIE, "owner");
  return result.state === "ok" ? result.id : null;
}

/** Whose conversations the browser may read by the code of a view. Expired, revoked and invalid all read "ended". */
export async function pageView(): Promise<PageRecipient> {
  const code = (await cookies()).get(VIEW_COOKIE)?.value;
  if (!code) return { state: "none" };
  const view = await authenticateView(code);
  return view.ok ? { state: "ok", recipient: view.recipient, exp: view.exp } : { state: "ended" };
}

/** What the link that signed the browser in can still give. It counts nothing. */
export async function pageLink(): Promise<PageLink> {
  const code = (await cookies()).get(LINK_COOKIE)?.value;
  if (!code) return { state: "none", remaining: 0, expiresAt: null };
  const verified = verifyHandoverCode(requiredEnv("AGENT_TOKEN_SECRET"), code, nowS());
  if (!verified.ok) {
    return { state: verified.reason === "expired" ? "expired" : "none", remaining: 0, expiresAt: null };
  }
  const remaining = verified.reveals - (await store().revealsUsed(verified.linkId));
  if (remaining <= 0) return { state: "used_up", remaining: 0, expiresAt: null };
  return { state: "ready", remaining, expiresAt: verified.exp };
}
