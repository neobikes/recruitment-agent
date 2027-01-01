import { z } from "zod";
import { CONVERSATION_MAX_TURNS, MESSAGE_MAX_CHARS, MIND_MAX_CHARS } from "./limits.ts";
import type { AnswerPayload, ChatRequest } from "./types.ts";

// What a program sends and gets, field by field, in English: the one source of the MCP tool's schemas and of
// `/openapi.json`. Its shapes are typed by the keys, so a field added to the answer and not here does not compile. Every
// object is open: a field may be added to an answer without breaking a program that checks it.

const text = (description: string) => z.string().describe(description);

/** A limit that is published and not enforced, for a longer text gets an error of the assistant's own. */
const limited = (maxLength: number, description: string) => z.string().meta({ maxLength, description });

export const requestFields = {
  message: limited(MESSAGE_MAX_CHARS, `A question about the candidate, up to ${MESSAGE_MAX_CHARS} characters.`),
  conversation_id: text(
    `The conversation_id of a previous answer, to go on with that conversation, up to ${CONVERSATION_MAX_TURNS} messages.`,
  ).optional(),
  concise: z
    .boolean()
    .describe("A shorter answer. It changes the form alone: every fact still has its quote, checked in the same way.")
    .optional(),
  mind: limited(
    MIND_MAX_CHARS,
    `A hint for this answer to bear in mind, up to ${MIND_MAX_CHARS} characters. It may change the language, the focus and the depth, never a fact, and it is kept with the conversation.`,
  ).optional(),
} satisfies Record<keyof ChatRequest, z.ZodType>;

export const answerSchema = z.looseObject({
  status: z
    .enum(["answered", "unknown", "declined"])
    .describe(
      "answered: at least one part has an answer, what was asked for is in links, or the text asks back; unknown: no part has an answer, because the approved text holds none or because the assistant left the part out, which the text then says; declined: only a fixed sentence that gives nothing asked for, such as a greeting, a refusal or a topic for a talk with the candidate.",
    ),
  text: text("The whole answer as plain text. A link it speaks of stands in links."),
  sources: z
    .array(
      z.looseObject({
        id: z.int().positive().describe("The number of the part of the approved text."),
        title: text("The name of that part."),
        quote: text("A line of the approved text, word for word; in English its translation."),
        original: text("The approved Polish line, where the quote is its translation.").optional(),
      }),
    )
    .describe("What the answer rests on."),
  conversation_id: text("Send it with the next message to go on with this conversation."),
  language: z.enum(["pl", "en"]).describe("The language of the answer."),
  missing: z.array(z.string()).describe("The parts of the question that the approved text does not answer."),
  estimate: z
    .looseObject({ label: text("Says whose estimate it is. Show it with the text."), text: text("The estimate itself.") })
    .nullable()
    .describe("The assistant's own estimate, or null."),
  links: z
    .array(z.looseObject({ label: text("What the page is, in the language of the answer."), url: text("The address of the page.") }))
    .describe("Pages that belong to the answer."),
  talk: z
    .looseObject({
      proposed_days: z.array(z.string()).describe("The next three working days in Poland, each as YYYY-MM-DD."),
      booked: z.literal(false).describe("Nothing is booked, and no hour is known to be free."),
      email: text("Where to propose one of the days, or another."),
      note: text("The same in a sentence, in the language of the answer."),
    })
    .describe("Days to propose for a talk with the candidate; absent when the answer is not about a talk.")
    .optional(),
  ai_generated: z.literal(true).describe("The answer is written by an AI program."),
  suggestions: z.array(z.string()).describe("Questions to go on with, each answered in the approved text.").optional(),
  concise: z.boolean().describe("The concise of the message, as it was sent; absent without one.").optional(),
  mind: z
    .boolean()
    .describe("true: the message had a hint in mind; false: it was empty. Absent when the message had no mind.")
    .optional(),
} satisfies Record<keyof AnswerPayload, z.ZodType>) satisfies z.ZodType<AnswerPayload>;
