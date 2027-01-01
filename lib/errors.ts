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
  mind_too_long: { status: 413, message: "The hint in mind is longer than 300 characters." },
  conversation_limit: { status: 422, message: "The conversation has reached its limit of 20 questions." },
  rate_limited: { status: 429, message: "Too many questions in a short time." },
  quota_exhausted: { status: 429, message: "The daily limit of this link is used up." },
  upstream_error: { status: 502, message: "The assistant could not produce an answer." },
  agent_paused: { status: 503, message: "The assistant is paused." },
  service_unavailable: { status: 503, message: "The service is unavailable." },
};

/** The field a request is refused for, by the name its sender knows, and what is wrong with it: “is missing”. */
export interface WrongField {
  name: string;
  problem: string;
}

export interface ErrorDetails {
  /** Needed by `rate_limited` and `quota_exhausted`. */
  retryAfterS?: number;
  /** Of an `invalid_request` for which one field is to blame. */
  wrong?: WrongField;
}

/** An error as a program reads it, the same over REST, MCP and A2A. */
export interface ErrorBody {
  code: AgentErrorCode;
  message: string;
  field?: string;
  retry_after?: number;
}

export function errorBody(code: AgentErrorCode, { retryAfterS, wrong }: ErrorDetails = {}): ErrorBody {
  const { message } = ERRORS[code];
  if (wrong !== undefined) return { code, message: `The field "${wrong.name}" ${wrong.problem}.`, field: wrong.name };
  if (code !== "rate_limited" && code !== "quota_exhausted") return { code, message };
  if (retryAfterS === undefined) throw new Error(`${code} needs retryAfterS`);
  return { code, message, retry_after: Math.max(1, Math.ceil(retryAfterS)) };
}

export function errorResponse(code: AgentErrorCode, details: ErrorDetails = {}): Response {
  const { status } = ERRORS[code];
  const headers = new Headers();
  const body = errorBody(code, details);
  if (body.retry_after !== undefined) headers.set("Retry-After", String(body.retry_after));
  if (status === 401) {
    const invalid = code === "invalid_credential" || code === "expired_credential";
    headers.set(
      "WWW-Authenticate",
      `Bearer realm="${new URL(candidate.profile.siteUrl).host}"${invalid ? ', error="invalid_token"' : ""}`,
    );
  }
  return Response.json(body, { status, headers });
}
