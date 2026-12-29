import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import type { AnswerPayload } from "../lib/types.ts";
import type { EvalCase } from "../scripts/eval.mts";

const NOTE = "jestem CTO, mów technicznie";
const CASE: EvalCase = {
  id: "a-case",
  set: "a-set",
  language: "pl",
  turns: [{ message: "Co zna?", concise: false, mind: NOTE }, { message: "A co jeszcze?" }],
  expect: {},
};
const ANSWER: AnswerPayload = {
  status: "answered",
  text: "",
  sources: [],
  conversation_id: "c_1",
  language: "pl",
  missing: [],
  estimate: null,
  links: [],
  ai_generated: true,
};

const scratch = mkdtempSync(join(tmpdir(), "eval-manner-test-"));
after(() => rmSync(scratch, { recursive: true }));

test("a question goes out with its turn's note and style, and the option sets only what the turn leaves out", async () => {
  const file = join(scratch, "cases.json");
  writeFileSync(file, JSON.stringify([CASE]));

  const sent: unknown[] = [];
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    sent.push(JSON.parse(body));
    response.setHeader("Content-Type", "application/json").end(JSON.stringify(ANSWER));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const script = join(import.meta.dirname, "../scripts/eval.mts");
    const child = spawn(process.execPath, [script, "--base", base, "--file", file, "--concise"], {
      env: { ...process.env, AGENT_TOKEN_SECRET: "a-made-up-secret-of-at-least-32-characters" },
      stdio: ["ignore", "ignore", "inherit"],
    });
    const [status] = (await once(child, "exit")) as [number | null];
    assert.equal(status, 0);
  } finally {
    server.close();
  }
  assert.deepEqual(sent, [
    { message: "Co zna?", concise: false, mind: NOTE },
    { message: "A co jeszcze?", conversation_id: "c_1", concise: true },
  ]);
});
