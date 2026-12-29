import { candidate } from "../candidate/index.ts";
import { signToken } from "../lib/tokens.ts";
import type { Reply, ReplyPart } from "../lib/types.ts";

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
    const reply = replies[requests.length];
    // Recorded first: a caller may take the failure for one of the model's and go on.
    requests.push(JSON.parse(init.body) as ModelRequestBody);
    if (reply === undefined) throw new Error("the model was called once too often");
    if (reply === FAILED) {
      const error = { type: "invalid_request_error", message: "a made-up failure" };
      return Response.json({ type: "error", error }, { status: 400 });
    }
    return Response.json({
      type: "message",
      id: `msg_${requests.length}`,
      model: "a-stand-in",
      role: "assistant",
      content: reply === FILTERED ? [] : [{ type: "text", text: JSON.stringify(reply) }],
      stop_reason: reply === FILTERED ? "refusal" : "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 100, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
    });
  };
  return requests;
}

const [first] = candidate.fragments;
const [line] = first.text.split("\n");

/** The source of `FACT`: the first line of the first fragment. */
export const FACT_SOURCE = { id: first.id, title: first.title, quote: line };
export const FACT: ReplyPart = { type: "fact", quotes: [{ fragment: first.id, quote: line }], text: line };
export const GAP: ReplyPart = { type: "gap", quotes: [], text: "Nie mam informacji o znajomości żeglarstwa." };

export function chatReply(parts: ReplyPart[], rest: Partial<Reply> = {}): Reply {
  return { language: "pl", parts, notices: [], links: [], ...rest };
}
