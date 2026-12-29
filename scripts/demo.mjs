// Runs the assistant on this computer and prints a link that opens it: node scripts/demo.mjs
//   AGENT_ANTHROPIC_API_KEY   the key of the model's questions
//   PORT                      3000 unless set
// The conversations live in the server's memory and every link ends with it.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { candidate } from "../candidate/index.ts";
import { newLinkId, signHandoverCode } from "../lib/tokens.ts";
import { installPackages, root } from "./install.mjs";

const NEXT = join(root, "node_modules/next/dist/bin/next");

/** Whether the server behind `origin` is the one started here: only that one accepts the code. It counts nothing. */
async function signsIn(origin, code) {
  try {
    const response = await fetch(`${origin}/api/session`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({ code }),
    });
    return response.ok && (await response.json()).kind === "recipient";
  } catch {
    // Not listening yet, or another program holds the port; then Next.js says so and ends.
    return false;
  }
}

async function main() {
  if (!process.env.AGENT_ANTHROPIC_API_KEY) {
    throw new Error(
      "Set your Anthropic API key first: export AGENT_ANTHROPIC_API_KEY=<key> (in PowerShell: $env:AGENT_ANTHROPIC_API_KEY = '<key>')",
    );
  }
  const port = process.env.PORT || "3000";
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) throw new Error("PORT is not a port");

  installPackages();

  const secret = randomBytes(32).toString("base64url");
  const code = signHandoverCode(secret, {
    linkId: newLinkId(),
    apiRecipient: "demo-program",
    webRecipient: "demo",
    reveals: 99,
    exp: candidate.profile.accessEndsAt,
  });
  const server = spawn(process.execPath, [NEXT, "dev", "--port", port], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, AGENT_STORE: "memory", AGENT_TOKEN_SECRET: secret },
  });
  server.on("error", (error) => {
    console.error(error.message);
    process.exit(1);
  });
  server.on("exit", (status) => process.exit(status ?? 1));
  // Ctrl+C reaches the server too; this process ends after it.
  process.on("SIGINT", () => {});

  const origin = `http://localhost:${port}`;
  while (!(await signsIn(origin, code))) await sleep(500);
  console.log(`\nThe assistant is ready: ${origin}/start#${code}\nCtrl+C ends it.\n`);
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
