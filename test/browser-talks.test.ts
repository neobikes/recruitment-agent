import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { POST as postChat } from "../app/api/chat/route.ts";
import { CONVERSATION_COOKIE, SESSION_COOKIE, TALK_COOKIE_PREFIX } from "../lib/auth.ts";
import { browserTalks } from "../lib/browser-talks.ts";
import { newConversationId } from "../lib/conversation.ts";
import { CONVERSATION_TTL_S } from "../lib/limits.ts";
import { store } from "../lib/store.ts";
import { signToken } from "../lib/tokens.ts";
import type { ChatRequest, WebAnswerPayload } from "../lib/types.ts";
import { chatReply, FACT, modelGives, SECRET } from "./anthropic.ts";

const ORIGIN = "https://assistant.example.com";
const NOW_S = Math.floor(Date.now() / 1000);
const DAY_S = 86_400;

/** A browser signed in as `recipient`: it keeps the cookies of every answer. */
function browser(recipient: string, exp: number) {
  const jar = new Map([[SESSION_COOKIE, signToken(SECRET, "recipient", recipient, exp)]]);
  return {
    cookies: () => [...jar].map(([name, value]) => ({ name, value })),
    async ask(body: ChatRequest): Promise<{ id: string; set: string[] }> {
      const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
      const response = await postChat(
        new Request(`${ORIGIN}/api/chat`, {
          method: "POST",
          headers: { host: new URL(ORIGIN).host, origin: ORIGIN, cookie },
          body: JSON.stringify(body),
        }),
      );
      assert.equal(response.status, 200);
      const set = response.headers.getSetCookie();
      for (const line of set) {
        const [name, value] = line.split(";")[0].split("=");
        jar.set(name, value);
      }
      return { id: ((await response.json()) as WebAnswerPayload).conversation_id, set };
    },
  };
}

function maxAgeOf(set: string[], name: string): number {
  const line = set.find((each) => each.startsWith(`${name}=`));
  assert.ok(line, `${name} is not set`);
  return Number(/Max-Age=(\d+)/.exec(line)?.[1]);
}

test("a browser lists what it asked, last asked first, and opens those conversations alone", async () => {
  modelGives(...Array.from({ length: 5 }, () => chatReply([FACT])));
  const mine = browser("people", NOW_S + 60 * DAY_S);
  const first = await mine.ask({ message: "Pierwsze\n pytanie?" });
  const second = await mine.ask({ message: "Drugie pytanie?" });
  const third = await mine.ask({ message: "Trzecie pytanie?" });
  await mine.ask({ message: "I dalej?", conversation_id: second.id });

  const { talks, opened } = await browserTalks("people", mine.cookies(), null);
  assert.deepEqual(
    talks.map(({ id, title }) => [id, title]),
    [
      [second.id, "Drugie pytanie?"],
      [third.id, "Trzecie pytanie?"],
      [first.id, "Pierwsze pytanie?"],
    ],
  );
  assert.equal(opened?.id, second.id);
  assert.equal((await browserTalks("people", mine.cookies(), first.id)).opened?.id, first.id);

  // The same recipient in another browser, and another recipient in the same one.
  const theirs = browser("people", NOW_S + DAY_S);
  const other = await theirs.ask({ message: "Cudze pytanie?" });
  assert.equal((await browserTalks("people", mine.cookies(), other.id)).opened, null);
  assert.deepEqual(await browserTalks("strangers", mine.cookies(), first.id), { talks: [], opened: null });

  // An id that is gone, and one that is none.
  const cookies = [`${TALK_COOKIE_PREFIX}${newConversationId()}`, `${TALK_COOKIE_PREFIX}*`].map((name) => ({ name, value: "1" }));
  cookies.push({ name: CONVERSATION_COOKIE, value: "agent2:paused" });
  assert.deepEqual(await browserTalks("people", cookies, null), { talks: [], opened: null });
});

test("the cookie that lists a conversation ends with it, or with the access when that is sooner", async (t) => {
  // Stopped, so that the seconds left are exact however long the answers take.
  mock.timers.enable({ apis: ["Date"], now: NOW_S * 1000 });
  t.after(() => mock.timers.reset());
  modelGives(...Array.from({ length: 3 }, () => chatReply([FACT])));
  const visitor = browser("lasting", NOW_S + 60 * DAY_S);
  const { id, set } = await visitor.ask({ message: "Pytanie?" });
  const name = `${TALK_COOKIE_PREFIX}${id}`;
  assert.equal(maxAgeOf(set, name), CONVERSATION_TTL_S);

  // A later question moves no end: the record keeps the one it began with.
  const conversation = await store().loadConversation(id);
  assert.ok(conversation);
  await store().saveConversation({ ...conversation, createdAt: new Date((NOW_S - 10 * DAY_S) * 1000).toISOString() });
  const later = await visitor.ask({ message: "I dalej?", conversation_id: id });
  assert.equal(maxAgeOf(later.set, name), CONVERSATION_TTL_S - 10 * DAY_S);

  const short = await browser("leaving", NOW_S + DAY_S).ask({ message: "Pytanie?" });
  assert.equal(maxAgeOf(short.set, `${TALK_COOKIE_PREFIX}${short.id}`), DAY_S);
});

test("a program's answer sets no cookie", async () => {
  modelGives(chatReply([FACT]));
  const token = signToken(SECRET, "recipient", "program", NOW_S + DAY_S);
  const response = await postChat(
    new Request(`${ORIGIN}/api/chat`, {
      method: "POST",
      headers: { host: new URL(ORIGIN).host, authorization: `Bearer ${token}` },
      body: JSON.stringify({ message: "Pytanie?" }),
    }),
  );
  assert.equal(response.status, 200);
  assert.deepEqual(response.headers.getSetCookie(), []);
});
