import type { z } from "zod";
import { errorResponse, type WrongField } from "./errors.ts";

// The body of a request against the schema of its route, and the field that is wrong with it.

const TYPES: Partial<Record<string, string>> = {
  string: "must be a string",
  boolean: "must be true or false",
  number: "must be a number",
  int: "must be a whole number",
};

/** The first field the schema refuses in `value`; undefined when no single field is at fault, as in a body that is no object. */
export function wrongFieldIn(error: z.ZodError, value: unknown): WrongField | undefined {
  const [issue] = error.issues;
  if (issue.path.length === 0) return undefined;
  const given = issue.path.reduce<unknown>((at, key) => (at as Record<PropertyKey, unknown> | undefined)?.[key], value);
  const problem = given === undefined ? "is missing" : issue.code === "invalid_type" ? TYPES[issue.expected] : undefined;
  return { name: issue.path.join("."), problem: problem ?? "is not valid" };
}

export type ReadBody<T> = { ok: true; data: T } | { ok: false; response: Response };

export async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<ReadBody<T>> {
  return bodyOf(await request.text(), schema);
}

/** The same of a body that has been read already. */
export function bodyOf<T>(text: string, schema: z.ZodType<T>): ReadBody<T> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, response: errorResponse("invalid_request") };
  }
  const body = schema.safeParse(json);
  if (body.success) return { ok: true, data: body.data };
  return { ok: false, response: errorResponse("invalid_request", { wrong: wrongFieldIn(body.error, json) }) };
}
