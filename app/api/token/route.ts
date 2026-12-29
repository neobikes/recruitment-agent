import { cookieValue, failureCode, isSameOrigin, LINK_COOKIE, nowS } from "../../../lib/auth.ts";
import { requiredEnv } from "../../../lib/env.ts";
import { errorResponse } from "../../../lib/errors.ts";
import { store, StoreUnavailable } from "../../../lib/store.ts";
import { signToken, verifyHandoverCode } from "../../../lib/tokens.ts";

// POST /api/token: the token for a program, one reveal of its link. The code of the link comes from the body { code },
// so a program needs no browser, or, without a body, from the cookie that /api/session set.
export async function POST(request: Request): Promise<Response> {
  let given: unknown;
  try {
    const text = await request.text();
    given = text === "" ? undefined : (JSON.parse(text) as { code?: unknown } | null)?.code;
  } catch {
    return errorResponse("invalid_request");
  }

  let code: string;
  if (given === undefined) {
    const cookie = cookieValue(request, LINK_COOKIE);
    if (!cookie) return errorResponse("missing_credential");
    if (!isSameOrigin(request)) return errorResponse("origin_not_allowed");
    code = cookie;
  } else {
    if (typeof given !== "string" || given === "") return errorResponse("invalid_request");
    code = given.trim();
  }

  const secret = requiredEnv("AGENT_TOKEN_SECRET");
  const verified = verifyHandoverCode(secret, code, nowS());
  if (!verified.ok) {
    return verified.reason === "expired"
      ? Response.json({ state: "expired" })
      : errorResponse(failureCode(verified.reason));
  }

  try {
    // Asked first, so a token nobody could use takes no reveal.
    if (await store().isRevoked(verified.apiRecipient)) return errorResponse("revoked_credential");
    const used = await store().takeReveal(verified.linkId, verified.exp);
    if (used > verified.reveals) return Response.json({ state: "used_up" });
    return Response.json({
      state: "revealed",
      agent_token: signToken(secret, "recipient", verified.apiRecipient, verified.exp),
      remaining: verified.reveals - used,
      expires_at: verified.exp,
    });
  } catch (error) {
    if (error instanceof StoreUnavailable) return errorResponse("service_unavailable");
    throw error;
  }
}
