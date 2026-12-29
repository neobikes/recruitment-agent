import type { AgentErrorCode } from "../lib/errors.ts";
import type { AccessTexts, Language, UiErrorText } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";

// `lib/errors.ts` gives only its type here: its values import the candidate, whose text must not reach the browser.

type TextKey = { ui: UiErrorText } | { candidate: keyof AccessTexts };

const TRY_LATER: TextKey = { ui: "try_later" };
const ACCESS_ENDED: TextKey = { candidate: "access_ended" };

const TEXT_OF: Record<AgentErrorCode, TextKey> = {
  invalid_request: TRY_LATER,
  missing_credential: ACCESS_ENDED,
  invalid_credential: { ui: "invalid_credential" },
  expired_credential: ACCESS_ENDED,
  revoked_credential: ACCESS_ENDED,
  origin_not_allowed: TRY_LATER,
  conversation_not_found: { ui: "conversation_not_found" },
  conversation_busy: { ui: "conversation_busy" },
  message_too_long: { ui: "message_too_long" },
  mind_too_long: { ui: "mind_too_long" },
  conversation_limit: { ui: "conversation_limit" },
  rate_limited: { ui: "rate_limited" },
  quota_exhausted: { candidate: "quota" },
  upstream_error: TRY_LATER,
  agent_paused: { candidate: "paused" },
  service_unavailable: TRY_LATER,
};

export interface RequestError {
  code: AgentErrorCode;
  /** Only `rate_limited` and `quota_exhausted` carry it. */
  retryAfterS: number | null;
}

/** What a request that got no answer at all is shown as. */
export const NO_ANSWER: RequestError = { code: "upstream_error", retryAfterS: null };

/** Reads the error of a route; a body that is not one, such as a page of the hosting's, reads as no answer. */
export async function readError(response: Response): Promise<RequestError> {
  const body = (await response.json().catch(() => null)) as { code?: unknown; retry_after?: unknown } | null;
  if (typeof body?.code !== "string" || !Object.hasOwn(TEXT_OF, body.code)) return NO_ANSWER;
  return {
    code: body.code as AgentErrorCode,
    retryAfterS: typeof body.retry_after === "number" ? body.retry_after : null,
  };
}

/** The one button an error is shown with. */
export type ErrorAction = "retry" | "write_to" | "new_conversation";

export function errorAction(code: AgentErrorCode): ErrorAction {
  if (code === "conversation_limit") return "new_conversation";
  // The candidate's texts are the ones that say to write.
  return "candidate" in TEXT_OF[code] ? "write_to" : "retry";
}

export function errorText({ code, retryAfterS }: RequestError, texts: AccessTexts, language: Language): string {
  const key = TEXT_OF[code];
  if ("candidate" in key) return texts[key.candidate][language];
  const text = uiText.errors[key.ui][language];
  if (code !== "rate_limited") return text;
  if (retryAfterS === null) throw new Error("rate_limited came without retry_after");
  return text.replace("{s}", String(retryAfterS));
}
