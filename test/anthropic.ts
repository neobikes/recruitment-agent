import { candidate } from "../candidate/index.ts";
import { signToken } from "../lib/tokens.ts";
import type { AskKind, Draft } from "../lib/types.ts";
import { draft, drafted, type DraftPart } from "./replies.ts";

// What a test of a route needs: the variables of a server on the memory store, a stand-in for Anthropic's Messages API
// in the place of `fetch`, and replies that pass the checks. A route takes the candidate that stands in `candidate/`,
// so nothing here names a word of any candidate.

export const SECRET = "a-made-up-secret-of-at-least-32-characters";
process.env.AGENT_TOKEN_SECRET = SECRET;
process.env.AGENT_ANTHROPIC_API_KEY = "a-made-up-key";
process.env.AGENT_STORE = "memory";
delete process.env.AGENT_MODEL_PRESET;
delete process.env.VERCEL;

export const IN_AN_HOUR = Math.floor(Date.now() / 1000) + 3600;

export function tokenOf(recipient: string): string {
  return signToken(SECRET, "recipient", recipient, IN_AN_HOUR);
}

/** The parts of a request to the model that a test reads. */
export interface ModelRequestBody {
  system: { text: string }[];
  messages: { role: "user" | "assistant" | "system"; content: { type: string; text: string }[] }[];
}

/** Stand in the place of a reply: the provider's filter stops the message, or the call fails. */
export const FILTERED = "filtered";
export const FAILED = "failed";

/** Stands in a reply for the words of whatever is asked. */
const WHAT_IS_ASKED = "{the message}";

function written(reply: object, question: string): string {
  return JSON.stringify(reply, (_, value: unknown) => (value === WHAT_IS_ASKED ? question : value));
}

/** A message of the API; null is one that the provider's filter stopped. */
const message = (text: string | null, tokens = { input_tokens: 100, output_tokens: 10 }) => ({
  type: "message",
  id: "msg_1",
  model: "a-stand-in",
  role: "assistant",
  content: text === null ? [] : [{ type: "text", text }],
  stop_reason: text === null ? "refusal" : "end_turn",
  stop_sequence: null,
  usage: { ...tokens, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
});

const isJudged = ({ system }: ModelRequestBody): boolean => /^You (?:compare one short text|check one sentence)/.test(system[0].text);
const verdictOn = ({ system }: ModelRequestBody): object =>
  system[0].text.startsWith("You compare")
    ? { words: "", against: "", verdict: "carried" }
    : { line: "", words: "", verdict: "open" };

/** The question of the newest message of a visitor in a request. */
function questionIn({ messages }: ModelRequestBody): string {
  const texts = messages.filter(({ role }) => role === "user").map(({ content }) => content[0].text);
  const newest = texts.findLast((text) => text.startsWith("{"));
  return newest === undefined ? "" : (JSON.parse(newest) as { question: string }).question;
}

/**
 * From now on the model gives `replies` one after another. Returns the requests it gets, in their order; a call past
 * the last reply, or to any other address, fails.
 */
export function modelGives(...replies: (object | typeof FILTERED | typeof FAILED)[]): ModelRequestBody[] {
  const requests: ModelRequestBody[] = [];
  globalThis.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url !== "https://api.anthropic.com/v1/messages" || typeof init?.body !== "string") {
      throw new Error("the stand-in answers only for the Messages API");
    }
    const request = JSON.parse(init.body) as ModelRequestBody;
    const reply = replies[requests.length];
    // The second model finds nothing wrong at no cost, and its calls are none of the requests.
    if (isJudged(request)) {
      return Response.json(message(JSON.stringify(verdictOn(request)), { input_tokens: 0, output_tokens: 0 }));
    }
    // Recorded first: a caller may take the failure for one of the model's and go on.
    requests.push(request);
    if (reply === undefined) throw new Error("the model was called once too often");
    if (reply === FAILED) {
      const error = { type: "invalid_request_error", message: "a made-up failure" };
      return Response.json({ type: "error", error }, { status: 400 });
    }
    return Response.json(message(reply === FILTERED ? null : written(reply, questionIn(request))));
  };
  return requests;
}

const [first] = candidate.fragments;
const [line] = first.lines;

/** The source of `FACT`: the first line of the first fragment. */
export const FACT_SOURCE = { id: first.id, title: first.title.pl, quote: line.pl };
export const FACT: DraftPart = drafted("fact")(line.pl, line.id);
export const GAP: DraftPart = drafted("gap")("Nie mam informacji o znajomości żeglarstwa.");

/** What the tests of the routes ask, unless they say what. */
export const QUESTION = "Czym się zajmuje ta osoba i czy zna się na żeglarstwie?";

/** What the model writes to a message of one piece: its parts, and a piece for each sentence of the code. */
export function chatReply(parts: DraftPart[], rest: Partial<Draft> & { kinds?: AskKind[] } = {}): Draft {
  const { kinds, ...fields } = rest;
  return draft(WHAT_IS_ASKED, parts, kinds, fields);
}
