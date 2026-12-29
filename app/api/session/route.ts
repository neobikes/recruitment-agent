import {
  authenticateView,
  deleteCookie,
  failureCode,
  isSameOrigin,
  LINK_COOKIE,
  nowS,
  OWNER_COOKIE,
  SESSION_COOKIE,
  setCookie,
  VIEW_COOKIE,
} from "../../../lib/auth.ts";
import { requiredEnv } from "../../../lib/env.ts";
import { errorResponse } from "../../../lib/errors.ts";
import { store, StoreUnavailable } from "../../../lib/store.ts";
import { isViewCode, signToken, verifyHandoverCode, verifyToken } from "../../../lib/tokens.ts";
import type { SessionKind } from "../../../lib/types.ts";

function signedIn(kind: SessionKind, cookies: string[]): Response {
  const headers = new Headers();
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return Response.json({ kind }, { headers });
}

async function withToken(secret: string, token: string): Promise<Response> {
  const verified = verifyToken(secret, token, nowS());
  if (!verified.ok) return errorResponse(failureCode(verified.reason));
  if (await store().isRevoked(verified.id)) return errorResponse("revoked_credential");
  return signedIn(verified.kind, [
    setCookie(verified.kind === "owner" ? OWNER_COOKIE : SESSION_COOKIE, token, verified.exp),
    // Otherwise the page for a program would offer the token of an older link.
    deleteCookie(LINK_COOKIE),
  ]);
}

async function withCode(secret: string, code: string): Promise<Response> {
  const verified = verifyHandoverCode(secret, code, nowS());
  if (!verified.ok) return errorResponse(failureCode(verified.reason));
  if (await store().isRevoked(verified.webRecipient)) return errorResponse("revoked_credential");
  const token = signToken(secret, "recipient", verified.webRecipient, verified.exp);
  return signedIn("recipient", [
    setCookie(SESSION_COOKIE, token, verified.exp),
    setCookie(LINK_COOKIE, code, verified.exp),
  ]);
}

/** Opens a view beside whatever else the browser is signed in to. */
async function withViewCode(code: string): Promise<Response> {
  const view = await authenticateView(code);
  return view.ok ? signedIn("view", [setCookie(VIEW_COOKIE, code, view.exp)]) : errorResponse(view.code);
}

// POST /api/session { token } or { code }: signs the browser in with a token, or with the code of a link or
// of a view. A code counts no reveal. The conversation cookie stays as it is.
export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return errorResponse("origin_not_allowed");

  let body: { token?: unknown; code?: unknown } | null;
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return errorResponse("invalid_request");
  }
  const { token, code } = body ?? {};
  const secret = requiredEnv("AGENT_TOKEN_SECRET");
  try {
    if (typeof token === "string" && token !== "" && code === undefined) return await withToken(secret, token.trim());
    if (typeof code === "string" && code !== "" && token === undefined) {
      const given = code.trim();
      return isViewCode(given) ? await withViewCode(given) : await withCode(secret, given);
    }
  } catch (error) {
    if (error instanceof StoreUnavailable) return errorResponse("service_unavailable");
    throw error;
  }
  return errorResponse("invalid_request");
}
