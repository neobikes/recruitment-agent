import { A2A_VERSION_HEADER, AgentCard, type Message, type Part, Role, SendMessageRequest } from "@a2a-js/sdk";
import {
  AgentEvent,
  type AgentExecutor,
  DefaultRequestHandler,
  InMemoryTaskStore,
  JsonRpcTransportHandler,
  ServerCallContext,
  validateVersion,
} from "@a2a-js/sdk/server";
// With its extension, because plain Node, which runs the tests, does not find `next/server`.
import { after } from "next/server.js";
import { z } from "zod";
import { authenticateApi } from "../../../lib/auth.ts";
import { wrongFieldIn } from "../../../lib/body.ts";
import { errorBody, errorResponse } from "../../../lib/errors.ts";
import { mannerSchema, runTurn, toAnswerPayload, type TurnOutcome } from "../../../lib/turn.ts";
import type { AnswerPayload } from "../../../lib/types.ts";
import { GET as getCard } from "../../.well-known/agent-card.json/route.ts";

// The assistant as an A2A agent: `SendMessage` over JSON-RPC, answered with one message that holds the text and the
// JSON of POST /api/chat. The credential is the same token, in `Authorization: Bearer <TOKEN>`; no cookie is read. A
// message's `contextId` is its conversation, and its `metadata` may hold the `concise` and `mind` of the REST API.

export const maxDuration = 120;

/** The first code that JSON-RPC leaves to a server; `data.code` says which of the assistant's errors it is. */
const REFUSED = -32000;

const card = AgentCard.fromJSON(await getCard().json());
const rpcSchema = z.record(z.string(), z.unknown());

type Refusal = Extract<TurnOutcome, { ok: false }>;
type MessageOutcome = { ok: true; payload: AnswerPayload } | Refusal;

function part(content: Part["content"], mediaType: string): Part {
  return { content, mediaType, filename: "", metadata: undefined };
}

function messageOf(payload: AnswerPayload): Message {
  return {
    messageId: crypto.randomUUID(),
    contextId: payload.conversation_id,
    taskId: "",
    role: Role.ROLE_AGENT,
    parts: [
      part({ $case: "text", value: payload.text }, "text/plain"),
      part({ $case: "data", value: payload }, "application/json"),
    ],
    metadata: undefined,
    extensions: [],
    referenceTaskIds: [],
  };
}

/** The answer to the text of a message; a part that is not text, or a field of a wrong type, is refused. */
async function turnOn(
  { parts, metadata }: Message,
  recipient: string,
  conversationId: string | null,
): Promise<MessageOutcome> {
  const sent = metadata ?? {};
  const fields = mannerSchema.safeParse(sent);
  const texts = parts.flatMap(({ content }) => (content?.$case === "text" ? [content.value] : []));
  if (texts.length < parts.length) {
    return { ok: false, code: "invalid_request", wrong: { name: "parts", problem: "must hold text alone" } };
  }
  if (!fields.success) {
    const wrong = wrongFieldIn(fields.error, sent);
    return { ok: false, code: "invalid_request", wrong: wrong && { ...wrong, name: `metadata.${wrong.name}` } };
  }
  const outcome = await runTurn({
    recipient,
    channel: "a2a",
    message: texts.join("\n"),
    messageField: "parts",
    conversationId,
    manner: fields.data,
    later: after,
  });
  return outcome.ok ? { ok: true, payload: toAnswerPayload(outcome.payload, fields.data) } : outcome;
}

/**
 * Publishes the answer or gives the refusal to `refuse`. It never throws: the library would turn the error into a
 * failed task, with its message in the answer and the whole of it in the log.
 */
function executorFor(recipient: string, params: unknown, refuse: (refusal: Refusal) => void): AgentExecutor {
  return {
    async execute({ userMessage }, eventBus) {
      try {
        // From the request itself: where the client gave none, the library has put a random one into `userMessage`.
        const contextId = SendMessageRequest.fromJSON(params).message?.contextId;
        const outcome = await turnOn(userMessage, recipient, contextId || null);
        if (outcome.ok) eventBus.publish(AgentEvent.message(messageOf(outcome.payload)));
        else refuse(outcome);
      } catch (error) {
        // The name alone: the rest of an error can carry the question or the whole prompt.
        console.error(`a message failed: ${error instanceof Error ? error.name : typeof error}`);
        refuse({ ok: false, code: "service_unavailable" });
      }
    },
    // An answer is a message and never a task, so there is none to cancel.
    async cancelTask() {},
  };
}

export async function POST(request: Request): Promise<Response> {
  const auth = await authenticateApi(request, { from: "header" });
  if (!auth.ok) return errorResponse(auth.code);

  // A body that is no JSON object goes on as an empty one, which the library refuses as an invalid request.
  const { data: rpc = {} } = rpcSchema.safeParse(await request.json().catch(() => null));
  const failed = (error: object) => Response.json({ jsonrpc: "2.0", id: rpc.id ?? null, error });

  const kept: { refusal?: Refusal } = {};
  const executor = executorFor(auth.recipient, rpc.params, (refusal) => {
    kept.refusal = refusal;
  });
  const handler = new JsonRpcTransportHandler(new DefaultRequestHandler(card, new InMemoryTaskStore(), executor));
  const requestedVersion = request.headers.get(A2A_VERSION_HEADER) ?? undefined;
  const context = new ServerCallContext({ requestedVersion });
  try {
    validateVersion(context.requestedVersion, card, "JSONRPC");
    const answer = await handler.handle(rpc, context);
    if (kept.refusal) {
      const data = errorBody(kept.refusal.code, kept.refusal);
      return failed({ code: REFUSED, message: data.message, data });
    }
    if (!(Symbol.asyncIterator in answer)) return Response.json(answer);
    // A method that streams is refused when its stream is first read, for the card offers no stream.
    await answer.next();
    throw new Error("a stream began, though the card offers none");
  } catch (error) {
    return failed(JsonRpcTransportHandler.mapToJSONRPCError(error));
  }
}
