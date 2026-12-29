import "server-only";
import { candidate } from "../candidate/index.ts";
import { formatDay, formatTime } from "./format.ts";
import { warsawDay } from "./limits.ts";
import { type Mail, type MailAccess, MailNotSent, sendMail } from "./mail.ts";
import { store } from "./store.ts";
import type { Channel, MailText } from "./types.ts";

// What the owner gets a mail about: a thumb down, once for a question, and the first question of a day. A mail holds no
// word of a conversation, only its address. It goes in one try, after the response, so it neither delays nor spoils it.

const ACCOUNT_VARIABLE = "AGENT_MAIL_ACCOUNT_ID";
const TOKEN_VARIABLE = "AGENT_MAIL_TOKEN";

/** Runs a task once the response is sent: `after` of Next.js, which only a route can call. */
export type Later = (task: () => Promise<void>) => void;

export interface Occasion {
  recipient: string;
  conversationId: string;
  channel: Channel;
  /** The time of the thumb or of the question. */
  at: string;
}

/** With one of the two variables set the task runs, so that the log says which one is missing. */
function mailsFor(recipient: string): boolean {
  const { notifies } = candidate.profile;
  return Object.hasOwn(notifies, recipient) && [ACCOUNT_VARIABLE, TOKEN_VARIABLE].some((name) => process.env[name]);
}

function access(): MailAccess {
  const { [ACCOUNT_VARIABLE]: accountId, [TOKEN_VARIABLE]: token } = process.env;
  if (!accountId) throw new MailNotSent(`${ACCOUNT_VARIABLE} is not set`);
  if (!token) throw new MailNotSent(`${TOKEN_VARIABLE} is not set`);
  return { accountId, token };
}

function escaped(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function mailOf({ subject, lines }: MailText, { recipient, conversationId, channel, at }: Occasion): Mail {
  const { profile, texts } = candidate;
  const link = `${profile.siteUrl}/panel?c=${encodeURIComponent(conversationId)}`;
  const values: Record<string, string> = {
    name: profile.notifies[recipient],
    day: formatDay(at, "pl"),
    time: formatTime(at),
    channel: texts.mails.channels[channel],
  };
  const filled = (text: string) => text.replace(/\{(name|day|time|channel)\}/g, (_, key: string) => values[key]);
  const anchor = `<a href="${escaped(link)}">${escaped(link)}</a>`;
  return {
    from: profile.mailFrom,
    to: profile.email,
    subject: filled(subject),
    text: lines.map((line) => filled(line).replace("{link}", link)).join("\n"),
    html: lines.map((line) => `<p>${escaped(filled(line)).replace("{link}", anchor)}</p>`).join("\n"),
  };
}

/** `mark` returns false when this mail has already gone. */
async function send(text: MailText, occasion: Occasion, mark: () => Promise<boolean>): Promise<void> {
  try {
    const allowed = access();
    if (await mark()) await sendMail(mailOf(text, occasion), allowed);
  } catch (error) {
    // Of any other error the name alone: its message can hold a header or an address.
    const reason = error instanceof MailNotSent ? error.message : error instanceof Error ? error.name : typeof error;
    console.error(`a mail did not go: ${reason}`);
  }
}

/** One mail for a question, whichever versions of its answer get a thumb down and however often. */
export function tellOfThumbDown(later: Later, occasion: Occasion, { turn, endS }: { turn: number; endS: number }): void {
  if (!mailsFor(occasion.recipient)) return;
  const mark = () => store().markNotified(occasion.conversationId, turn, endS);
  later(() => send(candidate.texts.mails.thumb_down, occasion, mark));
}

/** One mail for a day in Warsaw; it is called once the answer is stored, so that its link opens the conversation. */
export function tellOfQuestion(later: Later, occasion: Occasion): void {
  if (!mailsFor(occasion.recipient)) return;
  const mark = () => store().markDayNotified(occasion.recipient, warsawDay(new Date(occasion.at)));
  later(() => send(candidate.texts.mails.first_question, occasion, mark));
}
