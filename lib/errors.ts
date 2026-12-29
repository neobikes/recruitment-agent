import { candidate } from "../candidate/index.ts";

export type AgentErrorCode =
  | "invalid_request"
  | "missing_credential"
  | "invalid_credential"
  | "expired_credential"
  | "revoked_credential"
  | "origin_not_allowed"
  | "conversation_not_found"
  | "conversation_busy"
  | "message_too_long"
  | "mind_too_long"
  | "conversation_limit"
  | "rate_limited"
  | "quota_exhausted"
  | "upstream_error"
  | "agent_paused"
  | "service_unavailable";

export const ERRORS: Record<AgentErrorCode, { status: number; message: string }> = {
  invalid_request: { status: 400, message: "The request is not valid." },
  missing_credential: { status: 401, message: "No credential was sent." },
  invalid_credential: { status: 401, message: "The credential is not valid." },
  expired_credential: { status: 401, message: "The credential has expired." },
  revoked_credential: { status: 403, message: "The credential has been revoked." },
  origin_not_allowed: { status: 403, message: "The request's origin is not allowed." },
  conversation_not_found: { status: 404, message: "The conversation was not found." },
  conversation_busy: { status: 409, message: "The conversation is answering a previous question." },
  message_too_long: { status: 413, message: "The message is longer than 2000 characters." },
  mind_too_long: { status: 413, message: "The note in mind is longer than 300 characters." },
  conversation_limit: { status: 422, message: "The conversation has reached its limit of 20 questions." },
  rate_limited: { status: 429, message: "Too many questions in a short time." },
  quota_exhausted: { status: 429, message: "The daily limit of this link is used up." },
  upstream_error: { status: 502, message: "The assistant could not produce an answer." },
  agent_paused: { status: 503, message: "The assistant is paused." },
  service_unavailable: { status: 503, message: "The service is unavailable." },
};

export function errorResponse(code: AgentErrorCode, options: { retryAfterS?: number } = {}): Response {
  const { status, message } = ERRORS[code];
  const headers = new Headers();
  const body: { code: AgentErrorCode; message: string; retry_after?: number } = { code, message };
  if (code === "rate_limited" || code === "quota_exhausted") {
    if (options.retryAfterS === undefined) throw new Error(`${code} needs retryAfterS`);
    const retryAfter = Math.max(1, Math.ceil(options.retryAfterS));
    body.retry_after = retryAfter;
    headers.set("Retry-After", String(retryAfter));
  }
  if (status === 401) {
    const invalid = code === "invalid_credential" || code === "expired_credential";
    headers.set(
      "WWW-Authenticate",
      `Bearer realm="${new URL(candidate.profile.siteUrl).host}"${invalid ? ', error="invalid_token"' : ""}`,
    );
  }
  return Response.json(body, { status, headers });
}
