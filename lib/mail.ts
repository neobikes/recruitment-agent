import "server-only";
import { z } from "zod";

// One mail over Cloudflare's Email Service.

const TIMEOUT_MS = 10_000;

export interface Mail {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface MailAccess {
  accountId: string;
  token: string;
}

/** The mail did not go. Its message says why and may stand in a log: it holds no address and no word of the mail. */
export class MailNotSent extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = "MailNotSent";
  }
}

/** The addresses by what became of them; those of the lists that are not read here did not get the mail. */
const answerSchema = z.object({
  success: z.literal(true),
  result: z.object({ delivered: z.array(z.string()), queued: z.array(z.string()) }),
});

/** What Cloudflare's own number of the error is read from; its words may hold an address. */
const refusalSchema = z.object({ errors: z.array(z.object({ code: z.int() })).min(1) });

async function refusalOf(response: Response): Promise<string> {
  const refusal = refusalSchema.safeParse(await response.json().catch(() => null));
  return refusal.success ? `HTTP ${response.status}, code ${refusal.data.errors[0].code}` : `HTTP ${response.status}`;
}

/** Sends the mail, in one try. */
export async function sendMail(mail: Mail, { accountId, token }: MailAccess): Promise<void> {
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/email/sending/send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(mail),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new MailNotSent(await refusalOf(response));
  const answer = answerSchema.safeParse(await response.json().catch(() => null));
  if (!answer.success) throw new MailNotSent(`HTTP ${response.status} with an answer of another form`);
  const { delivered, queued } = answer.data.result;
  if (![...delivered, ...queued].includes(mail.to)) throw new MailNotSent("the address is neither delivered nor queued");
}
