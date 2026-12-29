import "server-only";
import type { AgentErrorCode } from "./errors.ts";
import { LINK_DAY_CAP_MICRO_USD, SPEND_CAP_MICRO_USD } from "./keys.ts";
import { DAY_LIMIT, secondsToWarsawMidnight, utcMonth, warsawDay } from "./limits.ts";
import { store } from "./store.ts";

export type Admission =
  /** `onCost` counts what a call of the model cost to the month and the day of the admission. */
  | { ok: true; onCost: (microUsd: number) => Promise<void> }
  | { ok: false; code: AgentErrorCode; retryAfterS?: number };

/**
 * Whether a recipient may make the model work now. The day's slot is taken last, so what any other limit refuses uses
 * no question of the day.
 */
export async function admit(recipient: string, now: Date): Promise<Admission> {
  const month = utcMonth(now);
  const day = warsawDay(now);

  const gate = await store().gate(recipient, now.getTime());
  if (gate.state === "paused") return { ok: false, code: "agent_paused" };
  if (gate.state === "limited") return { ok: false, code: "rate_limited", retryAfterS: gate.retryAfterS };
  if ((await store().spentMicroUsd(month)) >= SPEND_CAP_MICRO_USD) return { ok: false, code: "agent_paused" };
  if (
    (await store().spentToday(recipient, day)) >= LINK_DAY_CAP_MICRO_USD ||
    (await store().takeDaySlot(recipient, day)) > DAY_LIMIT
  ) {
    return { ok: false, code: "quota_exhausted", retryAfterS: secondsToWarsawMidnight(now) };
  }
  return { ok: true, onCost: (microUsd) => store().addSpend({ month, recipient, day }, microUsd) };
}
