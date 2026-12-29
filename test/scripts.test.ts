import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, mock, test } from "node:test";
import { POST as postSession } from "../app/api/session/route.ts";
import { candidate } from "../candidate/index.ts";
import { verifyHandoverCode, verifyToken, verifyViewCode } from "../lib/tokens.ts";

const SECRET = "a-made-up-secret-of-at-least-32-characters";
process.env.AGENT_TOKEN_SECRET = SECRET;
process.env.AGENT_STORE = "memory";
delete process.env.VERCEL;

const { siteUrl, accessEndsAt, ownerAccessEndsAt } = candidate.profile;
const folder = join(import.meta.dirname, "..");
const LINK = ["issue-link.mts", "--api", "program", "--web", "people"];
const TOKEN = ["issue-token.mts", "program"];
const VIEW = ["issue-view.mts", "people"];

const scratch = mkdtempSync(join(tmpdir(), "scripts-test-"));
after(() => rmSync(scratch, { recursive: true }));

function run([script, ...args]: string[]): { status: number | null; stdout: string; stderr: string } {
  return spawnSync(process.execPath, [join(folder, "scripts", script), ...args], { cwd: scratch, encoding: "utf8" });
}

function printed(command: string[]): string {
  const { status, stdout, stderr } = run(command);
  assert.equal(status, 0, stderr);
  return stdout;
}

function refused(command: string[], reason: RegExp): void {
  const { status, stdout, stderr } = run(command);
  assert.equal(status, 1, command.join(" "));
  assert.equal(stdout, "");
  assert.match(stderr, reason);
}

function codeOf(link: string): string {
  const start = `${siteUrl}/start#`;
  assert.ok(link.startsWith(start));
  return link.slice(start.length);
}

test("a made link signs in", async () => {
  const [link] = printed(LINK).split("\n");
  const code = codeOf(link);
  // An hour before the end of the access, so that the test passes on any day.
  mock.timers.enable({ apis: ["Date"], now: (accessEndsAt - 3600) * 1000 });
  try {
    const { host, origin } = new URL(siteUrl);
    const request = new Request(`${origin}/api/session`, {
      method: "POST",
      headers: { host, origin },
      body: JSON.stringify({ code }),
    });
    const response = await postSession(request);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { kind: "recipient" });
  } finally {
    mock.timers.reset();
  }
  const verified = verifyHandoverCode(SECRET, code, accessEndsAt);
  assert.ok(verified.ok);
  const { apiRecipient, webRecipient, reveals, exp } = verified;
  assert.deepEqual([apiRecipient, webRecipient, reveals, exp], ["program", "people", 30, accessEndsAt]);
});

test("a made token is the recipient's or the owner's", () => {
  for (const [args, kind, exp] of [
    [[], "recipient", accessEndsAt],
    [["--owner"], "owner", ownerAccessEndsAt],
  ] as const) {
    const token = printed([...TOKEN, ...args]).trim();
    assert.deepEqual(verifyToken(SECRET, token, exp), { ok: true, kind, id: "program", exp });
  }
});

test("a view's link opens the view and says the id that ends it; the owner's link holds the owner's token", () => {
  const [link, end, id] = printed(VIEW).split("\n");
  const view = verifyViewCode(SECRET, codeOf(link), accessEndsAt);
  assert.ok(view.ok);
  assert.deepEqual([view.recipient, view.exp, `id ${view.viewId}`], ["people", accessEndsAt, id]);
  assert.match(end, /^ends /);

  const owner = codeOf(printed([...TOKEN, "--owner", "--link"]).trim());
  const verified = verifyToken(SECRET, owner, ownerAccessEndsAt);
  assert.deepEqual(verified, { ok: true, kind: "owner", id: "program", exp: ownerAccessEndsAt });
});

test("a missing or a wrong argument is refused", () => {
  refused(["issue-link.mts"], /usage/);
  refused(["issue-link.mts", "--api", "program"], /usage/);
  refused(["issue-link.mts", "--web", "people"], /usage/);
  refused([...LINK, "more"], /usage/);
  refused(["issue-link.mts", "--api", "Program", "--web", "people"], /apiRecipient/);
  for (const reveals of ["0", "100"]) refused([...LINK, "--reveals", reveals], /from 1 to 99/);
  refused([...LINK, "--reveals", "many"], /usage/);
  refused(["issue-token.mts"], /usage/);
  refused(["issue-token.mts", "program", "people"], /usage/);
  refused(["issue-token.mts", "Program"], /id is outside/);
  refused([...TOKEN, "--link"], /usage/);
  refused(["issue-view.mts"], /usage/);
  refused(["issue-view.mts", "program", "people"], /usage/);
  refused(["issue-view.mts", "People"], /recipient is outside/);
});

test("--out writes a new file outside the repository and prints no credential", () => {
  for (const [command, name, output] of [
    [LINK, "link.txt", /^ends [^\n]+\n$/],
    [TOKEN, "token.txt", /^ends [^\n]+\n$/],
    [VIEW, "view.txt", /^ends [^\n]+\nid view-[0-9a-f]{16}\n$/],
  ] as const) {
    const file = join(scratch, name);
    assert.match(printed([...command, "--out", name]), output);
    const written = readFileSync(file, "utf8").trim();
    if (command === TOKEN) assert.equal(verifyToken(SECRET, written, accessEndsAt).ok, true);
    else {
      const verify = command === LINK ? verifyHandoverCode : verifyViewCode;
      assert.equal(verify(SECRET, codeOf(written), accessEndsAt).ok, true);
    }

    writeFileSync(file, "kept");
    refused([...command, "--out", file], /already exists/);
    assert.equal(readFileSync(file, "utf8"), "kept");

    for (const place of [folder, join(folder, "scripts")]) {
      const inside = join(place, `scripts-test-${process.pid}.txt`);
      try {
        refused([...command, "--out", inside], /inside the repository/);
        assert.equal(existsSync(inside), false);
      } finally {
        rmSync(inside, { force: true });
      }
    }
  }
});

test("pause and revoke send the store what they were told, and a wrong argument sends nothing", async () => {
  const sent: string[] = [];
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    // The client sends its commands together, and gets a result for each.
    const commands = JSON.parse(body) as unknown[][];
    sent.push(...commands.map((command) => command.join(" ").toLowerCase()));
    response.setHeader("Content-Type", "application/json").end(JSON.stringify(commands.map(() => ({ result: 1 }))));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { AGENT_STORE: _, ...rest } = process.env;
  const env = {
    ...rest,
    UPSTASH_REDIS_REST_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    UPSTASH_REDIS_REST_TOKEN: "a-made-up-token",
  };
  /** Not `run`, which would stop this process, and the server with it. */
  const statusOf = async (script: string, ...args: string[]): Promise<number> => {
    const child = spawn(process.execPath, [join(folder, "scripts", script), ...args], { env, stdio: "ignore" });
    return ((await once(child, "exit")) as [number])[0];
  };
  try {
    for (const [command, stored] of [
      [["pause.mts", "on"], "set agent2:paused 1 nx"],
      [["pause.mts", "off"], "del agent2:paused"],
      [["revoke.mts", "someone"], "sadd agent2:revoked someone"],
      [["revoke.mts", "someone", "--undo"], "srem agent2:revoked someone"],
    ] as const) {
      const [script, ...args] = command;
      assert.equal(await statusOf(script, ...args), 0, command.join(" "));
      assert.deepEqual(sent.splice(0), [stored]);
    }
    const wrong = [["pause.mts"], ["pause.mts", "ON"], ["pause.mts", "on", "off"], ["revoke.mts"], ["revoke.mts", "a", "b"], ["revoke.mts", "someone", "--undoo"]];
    const statuses = await Promise.all(wrong.map(([script, ...args]) => statusOf(script, ...args)));
    assert.deepEqual(statuses, wrong.map(() => 1));
    assert.deepEqual(sent, []);
  } finally {
    server.close();
  }
});
