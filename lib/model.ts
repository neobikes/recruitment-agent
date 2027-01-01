import "server-only";
import { createAnthropic, type AnthropicLanguageModelOptions } from "@ai-sdk/anthropic";
import { APICallError, generateText, NoObjectGeneratedError, NoOutputGeneratedError, Output, RetryError } from "ai";
import type { LanguageModelUsage, ModelMessage } from "ai";
import type { z } from "zod";
import { requiredEnv } from "./env.ts";

// One call of the model with a structured reply, and what it cost. No error object is ever logged or passed on: an
// `APICallError` carries the whole prompt in `requestBodyValues`.

const CALL_TIMEOUT_MS = 25_000;
const JUDGE_TIMEOUT_MS = 4_000;

interface Preset {
  model: string;
  options: Pick<AnthropicLanguageModelOptions, "thinking" | "effort">;
  maxOutputTokens: number;
  price: Price;
}

/** USD per million tokens, which is micro-USD per token. */
interface Price {
  input: number;
  cacheRead: number;
  cacheWriteOneHour: number;
  output: number;
}

const OPUS: Price = { input: 4, cacheRead: 0.2, cacheWriteOneHour: 8, output: 20 };
const SONNET: Price = { input: 2, cacheRead: 0.1, cacheWriteOneHour: 4, output: 10 };
const HAIKU: Price = { input: 0.1, cacheRead: 0.01, cacheWriteOneHour: 0.2, output: 0.5 };

const PRESETS = {
  "opus-5-6-low": {
    model: "claude-opus-5-6",
    options: { effort: "low" },
    maxOutputTokens: 4000,
    price: OPUS,
  },
  "sonnet-5-5-low": {
    model: "claude-sonnet-5-5",
    options: { thinking: { type: "between_tools" }, effort: "low" },
    maxOutputTokens: 2000,
    price: SONNET,
  },
  "sonnet-5-5-medium": {
    model: "claude-sonnet-5-5",
    options: { thinking: { type: "adaptive" }, effort: "medium" },
    maxOutputTokens: 4000,
    price: SONNET,
  },
  "sonnet-5-6-low": {
    model: "claude-sonnet-5-6",
    options: { effort: "low" },
    maxOutputTokens: 3000,
    price: SONNET,
  },
  "haiku-5-5-medium": {
    model: "claude-haiku-5-5",
    options: { effort: "medium" },
    maxOutputTokens: 1500,
    price: HAIKU,
  },
} satisfies Record<string, Preset>;

type PresetName = keyof typeof PRESETS;

const DEFAULT_PRESET: PresetName = "opus-5-6-low";

/** The assistant is paused by its provider: the credit balance is used up or a usage limit is reached. */
export class AgentPaused extends Error {
  constructor() {
    super("agent paused");
    this.name = "AgentPaused";
  }
}

/** The call failed for any other reason, the time limit included; `code` is a word, never the error's text. */
export class UpstreamFailed extends Error {
  readonly code: "call_failed" | "usage_missing";
  constructor(code: UpstreamFailed["code"]) {
    super("upstream failed");
    this.name = "UpstreamFailed";
    this.code = code;
  }
}

/** Whether a call of the model failed, for whichever of the two reasons. */
export function isCallFailure(error: unknown): boolean {
  return error instanceof UpstreamFailed || error instanceof AgentPaused;
}

export interface SystemBlock {
  text: string;
  /** Kept in the provider's cache for an hour, together with every block before it. */
  cached: boolean;
}

export interface ModelRequest<T> {
  system: readonly SystemBlock[];
  messages: readonly ModelMessage[];
  schema: z.ZodType<T>;
}

type Outcome<T> = { kind: "object"; value: T } | { kind: "no_object" } | { kind: "filtered" };
export type ModelResult<T> = Outcome<T> & { costMicroUsd: number };
/** `callModel`, or a stand-in for it. */
export type ModelCall<T> = (request: ModelRequest<T>) => Promise<ModelResult<T>>;

function isPresetName(name: string): name is PresetName {
  return Object.hasOwn(PRESETS, name);
}

/** The preset of the answers. */
function preset(): Preset {
  const name = process.env.AGENT_MODEL_PRESET ?? DEFAULT_PRESET;
  if (!isPresetName(name)) throw new Error(`AGENT_MODEL_PRESET is none of ${Object.keys(PRESETS).join(", ")}`);
  return PRESETS[name];
}

function microUsdOf(usage: LanguageModelUsage | undefined, price: Price): number {
  const input = usage?.inputTokenDetails.noCacheTokens;
  const cacheRead = usage?.inputTokenDetails.cacheReadTokens;
  const cacheWrite = usage?.inputTokenDetails.cacheWriteTokens;
  const output = usage?.outputTokens;
  if (input === undefined || cacheRead === undefined || cacheWrite === undefined || output === undefined) {
    throw new UpstreamFailed("usage_missing");
  }
  return Math.ceil(
    input * price.input + cacheRead * price.cacheRead + cacheWrite * price.cacheWriteOneHour + output * price.output,
  );
}

function isCreditExhausted(error: unknown): boolean {
  return (
    APICallError.isInstance(error) &&
    error.statusCode === 400 &&
    (error.message.includes("credit balance is too low") || error.message.includes("usage limits"))
  );
}

export function callModel<T>(request: ModelRequest<T>): Promise<ModelResult<T>> {
  return callWith(request, preset(), { retries: 1, timeoutMs: CALL_TIMEOUT_MS });
}

/** One call of a model that judges a piece of an answer: once, and in time or not at all. */
const judging =
  (name: PresetName) =>
  <T>(request: ModelRequest<T>): Promise<ModelResult<T>> =>
    callWith(request, PRESETS[name], { retries: 0, timeoutMs: JUDGE_TIMEOUT_MS });

/** The models that passed the trial, each for its own question. */
export const JUDGES = { part: judging("sonnet-5-6-low"), gap: judging("haiku-5-5-medium") };

async function callWith<T>(
  { system, messages, schema }: ModelRequest<T>,
  { model, options, maxOutputTokens, price }: Preset,
  { retries, timeoutMs }: { retries: number; timeoutMs: number },
): Promise<ModelResult<T>> {
  const anthropic = createAnthropic({ apiKey: requiredEnv("AGENT_ANTHROPIC_API_KEY") });
  let outcome: Outcome<T>;
  let usage: LanguageModelUsage | undefined;
  try {
    const result = await generateText({
      model: anthropic(model),
      instructions: system.map(({ text, cached }) => ({
        role: "system",
        content: text,
        ...(cached && { providerOptions: { anthropic: { cacheControl: { type: "ephemeral", ttl: "1h" } } } }),
      })),
      messages: [...messages],
      // What the operator says of one reply stands after the newest message (`lib/manner.ts`).
      allowSystemInMessages: true,
      output: Output.object({ schema }),
      maxOutputTokens,
      maxRetries: retries,
      abortSignal: AbortSignal.timeout(timeoutMs),
      providerOptions: {
        anthropic: { ...options, structuredOutputMode: "outputFormat" } satisfies AnthropicLanguageModelOptions,
      },
    });
    usage = result.usage;
    if (result.finishReason === "content-filter") {
      outcome = { kind: "filtered" };
    } else {
      try {
        outcome = { kind: "object", value: result.output };
      } catch (error) {
        if (!NoOutputGeneratedError.isInstance(error)) throw error;
        outcome = { kind: "no_object" };
      }
    }
  } catch (caught) {
    const error = RetryError.isInstance(caught) ? caught.lastError : caught;
    if (NoObjectGeneratedError.isInstance(error)) {
      usage = error.usage;
      outcome = { kind: error.finishReason === "content-filter" ? "filtered" : "no_object" };
    } else if (isCreditExhausted(error)) {
      throw new AgentPaused();
    } else {
      throw new UpstreamFailed("call_failed");
    }
  }
  return { ...outcome, costMicroUsd: microUsdOf(usage, price) };
}
