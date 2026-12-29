import { requiredEnv } from "./env.ts";
import type { AgentErrorCode } from "./errors.ts";
import { store, StoreUnavailable } from "./store.ts";
import { verifyToken, verifyViewCode, type VerifyFailure } from "./tokens.ts";

export const SESSION_COOKIE = "__Host-agent2_session";
export const OWNER_COOKIE = "__Host-agent2_owner";
/** Holds the id of the conversation the browser asked in last. */
export const CONVERSATION_COOKIE = "__Host-agent2_conversation";
/** The id of a conversation follows it: one cookie for each that the browser has asked in. */
export const TALK_COOKIE_PREFIX = "__Host-agent2_talk_";
/** Holds the code of the link that signed the browser in. */
export const LINK_COOKIE = "__Host-agent2_link";
/** Holds the code that opens a recipient's conversations for reading, and nothing else. */
export const VIEW_COOKIE = "__Host-agent2_view";

const COOKIE_ATTRIBUTES = "Path=/; HttpOnly; Secure; SameSite=Lax";
const BEARER_PATTERN = /^bearer (\S+)$/i;

export type ApiAuth =
  | { ok: true; recipient: string; exp: number; token: string; via: "bearer" | "cookie" }
  | { ok: false; code: AgentErrorCode };

export type ViewAuth =
  | { ok: true; recipient: string; exp: number }
  | { ok: false; code: "invalid_credential" | "expired_credential" | "revoked_credential" };

/** The clock in Unix seconds. */
export function nowS(): number {
  return Math.floor(Date.now() / 1000);
}

/** The `Set-Cookie` text of a cookie that ends at `expS`. Every value here is of characters a cookie may hold. */
export function setCookie(name: string, value: string, expS: number): string {
  return `${name}=${value}; Max-Age=${Math.max(0, expS - nowS())}; ${COOKIE_ATTRIBUTES}`;
}

/** The `Set-Cookie` text that deletes a cookie. */
export function deleteCookie(name: string): string {
  return `${name}=; Max-Age=0; ${COOKIE_ATTRIBUTES}`;
}

export function cookieValue(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (header === null) return null;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() === name) return part.slice(separator + 1).trim();
  }
  return null;
}

export function failureCode(reason: VerifyFailure): "invalid_credential" | "expired_credential" {
  return reason === "expired" ? "expired_credential" : "invalid_credential";
}

/**
 * Whether the request carries an Origin whose host is the Host it was sent to. A missing, "null" or unreadable Origin
 * is not: browsers send one on every POST.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

/**
 * Who asks, by the token in the `Authorization` header, by the session cookie, or by either, the header first. The
 * signature is checked before any call of the database, so a made-up token costs nothing.
 */
export async function authenticateApi(
  request: Request,
  { from }: { from: "header" | "cookie" | "either" },
): Promise<ApiAuth> {
  let token: string | null = null;
  let via: "bearer" | "cookie" = "bearer";
  const header = from === "cookie" ? null : request.headers.get("authorization");
  if (header !== null) {
    const match = BEARER_PATTERN.exec(header);
    if (!match) return { ok: false, code: "invalid_credential" };
    token = match[1];
  } else if (from !== "header") {
    token = cookieValue(request, SESSION_COOKIE);
    via = "cookie";
  }
  if (!token) return { ok: false, code: "missing_credential" };

  const verified = verifyToken(requiredEnv("AGENT_TOKEN_SECRET"), token, nowS());
  if (!verified.ok) return { ok: false, code: failureCode(verified.reason) };
  if (verified.kind !== "recipient") return { ok: false, code: "invalid_credential" };

  if (via === "cookie" && request.method !== "GET" && !isSameOrigin(request)) {
    return { ok: false, code: "origin_not_allowed" };
  }

  try {
    if (await store().isRevoked(verified.id)) return { ok: false, code: "revoked_credential" };
  } catch (error) {
    if (error instanceof StoreUnavailable) return { ok: false, code: "service_unavailable" };
    throw error;
  }
  return { ok: true, recipient: verified.id, exp: verified.exp, token, via };
}

/** Whose conversations the code of a view opens. It ends with its own id revoked, or with its recipient's. */
export async function authenticateView(code: string): Promise<ViewAuth> {
  const verified = verifyViewCode(requiredEnv("AGENT_TOKEN_SECRET"), code, nowS());
  if (!verified.ok) return { ok: false, code: failureCode(verified.reason) };
  const { viewId, recipient, exp } = verified;
  const revoked = await Promise.all([viewId, recipient].map((id) => store().isRevoked(id)));
  return revoked.includes(true) ? { ok: false, code: "revoked_credential" } : { ok: true, recipient, exp };
}
