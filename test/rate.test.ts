import assert from "node:assert/strict";
import { test } from "node:test";
import { POST as postChat } from "../app/api/chat/route.ts";
import { POST as postRate } from "../app/api/rate/route.ts";
import { SESSION_COOKIE } from "../lib/auth.ts";
import { COMMENT_MAX_CHARS } from "../lib/limits.ts";
import { placesOf } from "../lib/ratings.ts";
import { store } from "../lib/store.ts";
import { PLAIN } from "../lib/style.ts";
import type { ChatRequest, Conversation, RatedPlace, RateRequest, Ratings, WebAnswerPayload } from "../lib/types.ts";
import { chatReply, FACT, modelGives, tokenOf } from "./anthropic.ts";

const ORIGIN = "https://assistant.example.com";

function post(path: string, body: unknown, headers: Record<string, string>): Request {
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { host: new URL(ORIGIN).host, ...headers },
    body: JSON.stringify(body),
  });
}

const signedIn = (recipient: string) => ({ cookie: `${SESSION_COOKIE}=${tokenOf(recipient)}`, origin: ORIGIN });

async function answered(body: ChatRequest): Promise<WebAnswerPayload> {
  const response = await postChat(post("/api/chat", body, signedIn("people")));
  assert.equal(response.status, 200);
  return (await response.json()) as WebAnswerPayload;
}

const rate = (body: RateRequest, headers = signedIn("people")) => postRate(post("/api/rate", body, headers));

async function stored(id: string): Promise<{ conversation: Conversation; ratings: Ratings }> {
  const conversation = await store().loadConversation(id);
  assert.ok(conversation);
  return { conversation, ratings: await store().loadRatings(placesOf(conversation)) };
}

test("a rating is saved, changed and taken back, and an answer stored meanwhile loses none", async () => {
  modelGives(chatReply([FACT]), chatReply([FACT]));
  const { conversation_id, turn } = await answered({ message: "Pierwsze pytanie?" });
  const place = { conversation_id, turn, ...PLAIN };
  const key = `${conversation_id}:0:plain`;

  assert.equal((await rate({ ...place, thumb: "down", comment: "  nie o to pytam " })).status, 204);
  const down = (await stored(conversation_id)).ratings[key];
  assert.deepEqual([down?.thumb, down?.comment], ["down", "nie o to pytam"]);

  // The rating comes while the next answer is being written: neither may undo the other.
  const model = globalThis.fetch;
  globalThis.fetch = async (...request) => {
    assert.equal((await rate({ ...place, thumb: "up" })).status, 204);
    return model(...request);
  };
  await answered({ message: "Drugie pytanie?", conversation_id });
  const { conversation, ratings } = await stored(conversation_id);
  assert.equal(conversation.turns.length, 2);
  assert.deepEqual([ratings[key]?.thumb, ratings[key]?.comment], ["up", null]);

  assert.equal((await rate({ ...place, thumb: null })).status, 204);
  assert.deepEqual((await stored(conversation_id)).ratings, {});
});

test("a rating of what is not there, of somebody else's or by a program is refused and saves nothing", async () => {
  modelGives(chatReply([FACT]));
  const { conversation_id, turn } = await answered({ message: "Pytanie?" });
  const down: RateRequest = { conversation_id, turn, ...PLAIN, thumb: "down" };
  const program = { authorization: `Bearer ${tokenOf("people")}`, cookie: "", origin: ORIGIN };
  for (const [body, status, headers] of [
    [down, 404, signedIn("others")],
    [{ ...down, conversation_id: "c_made-up" }, 404, undefined],
    [down, 401, program],
    [{ ...down, turn: 1 }, 400, undefined],
    [{ ...down, concise: true }, 400, undefined],
    [{ ...down, thumb: "up", comment: "ale" }, 400, undefined],
    [{ ...down, comment: "x".repeat(COMMENT_MAX_CHARS + 1) }, 400, undefined],
  ] as const) {
    assert.equal((await rate(body, headers)).status, status, JSON.stringify(body));
  }
  const place: RatedPlace = { conversationId: conversation_id, turn, style: "plain" };
  const named: RatedPlace[] = [place, { ...place, turn: 1 }, { ...place, style: "concise" }, { ...place, conversationId: "c_made-up" }];
  assert.deepEqual(await store().loadRatings(named), {});
});
