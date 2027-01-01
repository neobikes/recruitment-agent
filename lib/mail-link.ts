import { longDay } from "./talk-days.ts";
import type { GapMailTexts, Language, TalkTexts } from "./types.ts";

// The address of a ready mail, by RFC 6068. Pure: the chat, a client component, imports it.

/** The whole address of a ready mail: not every system hands a longer one over to its mail program. */
const ADDRESS_MAX_CHARS = 1900;

const CUT = "…";

export interface MailLink {
  href: string;
  label: string;
}

/** Half of a character, which a question may hold and which cannot be encoded, becomes the sign of an unknown one. */
function encoded(text: string): string {
  return encodeURIComponent(text.replace(/\r\n?|\n/g, "\r\n").toWellFormed());
}

export function mailLink(to: string, subject: string, body: string): string {
  const address = to.split("@").map(encodeURIComponent).join("@");
  return `mailto:${address}?subject=${encoded(subject)}&body=${encoded(body)}`;
}

/** `text` cut at its end, between two code points, where it would take more than `room` characters of an address. */
function fitted(text: string, room: number): string {
  const roomWhenCut = room - encoded(CUT).length;
  let taken = 0;
  let kept = 0;
  for (const char of text) {
    taken += encoded(char).length;
    if (taken <= roomWhenCut) kept += char.length;
    if (taken > room) return text.slice(0, kept) + CUT;
  }
  return text;
}

/** A mail before it is a link. */
export interface Mail {
  to: string;
  subject: string;
  body: string;
}

const hrefOf = ({ to, subject, body }: Mail): string => mailLink(to, subject, body);

/** The mail that `mailWith` makes of a question, which is cut where the address of the whole would be too long. */
function withQuestion(question: string, mailWith: (asked: string) => Mail): Mail {
  // One sign for each new line, so that the length of the whole is the sum of its signs.
  const asked = question.trim().replace(/\r\n?/g, "\n");
  return mailWith(fitted(asked, ADDRESS_MAX_CHARS - hrefOf(mailWith("")).length));
}

/** The mail to the candidate with a question that the assistant could not answer. */
export function gapMail(texts: GapMailTexts, email: string, question: string, language: Language): MailLink {
  const mail = withQuestion(question, (asked) => ({
    to: email,
    subject: texts.subject[language],
    body: texts.body[language].replace("{question}", () => asked),
  }));
  return { href: hrefOf(mail), label: texts.label[language].replace("{email}", () => email) };
}

/** Stands for the day that the visitor will name. */
const LEFT_OPEN = "…";

/**
 * The mail that proposes a day for a talk, `day` being null for another one than those offered. `open` is what the assistant
 * could not answer in the same message, null when it answered all of it.
 */
export function talkMail(
  { subject, body, open_question, closing }: TalkTexts,
  { email, day, open, language }: { email: string; day: string | null; open: string | null; language: Language },
): { href: string; text: string } {
  const named = day === null ? LEFT_OPEN : longDay(day, language);
  const of = (asked: string | null): Mail => ({
    to: email,
    subject: subject[language].replace("{day}", () => named),
    body: [
      body[language].replace("{day}", () => named),
      ...(asked === null ? [] : [open_question[language].replace("{question}", () => asked)]),
      closing[language],
    ].join("\n"),
  });
  const { to, subject: title, body: whole } = of(open);
  // What is copied has no limit of length, so nothing is cut there.
  return { href: hrefOf(open === null ? of(null) : withQuestion(open, of)), text: `${to}\n${title}\n\n${whole}` };
}
