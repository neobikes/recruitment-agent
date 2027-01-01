import assert from "node:assert/strict";
import { test } from "node:test";
import { gapMail } from "../lib/mail-link.ts";
import { candidate } from "./fixture.ts";

const EMAIL = "ada@example.com";
const { gap_mail: texts } = candidate.texts;

/** What a mail program reads in the link. */
function read(href: string): { subject: string; body: string } {
  const [, subject, body] = /^mailto:ada@example\.com\?subject=([^&?#]*)&body=([^&?#]*)$/.exec(href) ?? assert.fail(href);
  return { subject: decodeURIComponent(subject), body: decodeURIComponent(body) };
}

const bodyWith = (question: string) => texts.body.pl.replace("{question}", () => question);

test("the link holds the subject and the whole question, whatever is written in it", () => {
  const { href, label } = gapMail(texts, EMAIL, "  Czy zna „Gżegżółkę” & C#?\n100% $& 😀 a=b  ", "pl");
  assert.equal(label, "Zapytaj Adę: ada@example.com");
  assert.ok(href.startsWith("mailto:ada@example.com?subject="));
  // A new line in a mail link is CRLF: RFC 6068, section 5.
  assert.deepEqual(read(href), { subject: texts.subject.pl, body: bodyWith("Czy zna „Gżegżółkę” & C#?\r\n100% $& 😀 a=b") });
});

test("the mail speaks the language it is asked for in", () => {
  const { href, label } = gapMail(texts, EMAIL, "Does she sail?", "en");
  assert.equal(label, "Ask Ada: ada@example.com");
  assert.deepEqual(read(href), {
    subject: texts.subject.en,
    body: "Hello, your AI assistant had no answer to my question: “Does she sail?”",
  });
});

test("a question too long for a link is cut between two characters, and only then", () => {
  for (const letter of ["ą", "😀", "a", "\n"]) {
    const question = `Czy${letter.repeat(2000)}?`;
    const { href } = gapMail(texts, EMAIL, question, "pl");
    assert.ok(href.length <= 1900, `${href.length} characters`);
    // As much as fits: one more letter would not.
    assert.ok(href.length + encodeURIComponent(letter.replace("\n", "\r\n")).length > 1900, `${href.length} characters`);
    const kept = read(href).body.replaceAll("\r\n", "\n").split("Czy")[1].replace(/…”$/, "");
    assert.equal(kept, letter.repeat([...kept].length));
  }
  const free = 1900 - gapMail(texts, EMAIL, "", "pl").href.length;
  assert.deepEqual(read(gapMail(texts, EMAIL, "a".repeat(free), "pl").href).body, bodyWith("a".repeat(free)));
  assert.equal(gapMail(texts, EMAIL, "a".repeat(free), "pl").href.length, 1900);
});
