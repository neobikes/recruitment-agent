import assert from "node:assert/strict";
import { test } from "node:test";
import { POST as postSession } from "../app/api/session/route.ts";
import { POST as postToken } from "../app/api/token/route.ts";
import { authenticateApi, authenticateView, LINK_COOKIE, OWNER_COOKIE, SESSION_COOKIE, VIEW_COOKIE } from "../lib/auth.ts";
import { store } from "../lib/store.ts";
import {
  newLinkId,
  newViewId,
  signHandoverCode,
  signToken,
  signViewCode,
  verifyHandoverCode,
  verifyToken,
  verifyViewCode,
  type HandoverFields,
} from "../lib/tokens.ts";

const SECRET = "a-made-up-secret-of-at-least-32-characters";
process.env.AGENT_TOKEN_SECRET = SECRET;
process.env.AGENT_STORE = "memory";
delete process.env.VERCEL;

const ORIGIN = "https://assistant.example.com";
const now = Math.floor(Date.now() / 1000);
const inAnHour = now + 3600;

function link(fields: Partial<HandoverFields> = {}): HandoverFields {
  return { linkId: newLinkId(), apiRecipient: "program", webRecipient: "people", reveals: 2, exp: inAnHour, ...fields };
}

function post(path: string, body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { host: new URL(ORIGIN).host, ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const signIn = (body: unknown) => postSession(post("/api/session", body, { origin: ORIGIN }));

/** The value of each cookie a response sets; "" for a cookie it deletes. */
function cookiesOf(response: Response): Record<string, string> {
  return Object.fromEntries(
    response.headers.getSetCookie().map((line) => {
      const [pair, ...attributes] = line.split("; ");
      for (const attribute of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/"]) {
        assert.ok(attributes.includes(attribute), `${attribute} is missing`);
      }
      const separator = pair.indexOf("=");
      const deleted = attributes.includes("Max-Age=0");
      assert.equal(deleted, separator === pair.length - 1);
      return [pair.slice(0, separator), pair.slice(separator + 1)];
    }),
  );
}

async function refused(response: Response, status: number, code: string): Promise<void> {
  assert.equal(response.status, status);
  assert.equal(((await response.json()) as { code: string }).code, code);
}

test("a token and a link's code hold until their end, and with no character changed", () => {
  const token = signToken(SECRET, "recipient", "program", inAnHour);
  assert.deepEqual(verifyToken(SECRET, token, inAnHour), { ok: true, kind: "recipient", id: "program", exp: inAnHour });
  assert.deepEqual(verifyToken(SECRET, token, inAnHour + 1), { ok: false, reason: "expired" });

  const fields = link({ reveals: 99 });
  const code = signHandoverCode(SECRET, fields);
  assert.deepEqual(verifyHandoverCode(SECRET, code, inAnHour), { ok: true, ...fields });
  assert.deepEqual(verifyHandoverCode(SECRET, code, inAnHour + 1), { ok: false, reason: "expired" });

  const owner = signToken(SECRET, "owner", "program", inAnHour);
  const view = signViewCode(SECRET, { viewId: newViewId(), recipient: "people", exp: inAnHour });
  assert.deepEqual(verifyViewCode(SECRET, view, inAnHour + 1), { ok: false, reason: "expired" });

  const verifiers = [[token, verifyToken], [owner, verifyToken], [code, verifyHandoverCode], [view, verifyViewCode]] as const;
  for (const [text, verify] of verifiers) {
    for (let i = 0; i < text.length; i += 1) {
      // The next character of the alphabet: in the last place it can decode to the same bytes.
      for (const other of [String.fromCharCode(text.charCodeAt(i) + 1), text[i] === "0" ? "1" : "0"]) {
        const changed = text.slice(0, i) + other + text.slice(i + 1);
        assert.equal(verify(SECRET, changed, now).ok, false, `character ${i} changed to ${other}`);
      }
    }
    assert.equal(verify(`${SECRET}-of-another-server`, text, now).ok, false);
  }
  for (const reveals of [0, 100]) assert.throws(() => signHandoverCode(SECRET, link({ reveals })));
});

test("a link signs the browser in and counts nothing; each token of a program counts one, up to the last", async () => {
  const code = signHandoverCode(SECRET, link());
  for (let i = 0; i < 3; i += 1) {
    const response = await signIn({ code });
    assert.deepEqual(await response.json(), { kind: "recipient" });
    const cookies = cookiesOf(response);
    assert.equal(cookies[LINK_COOKIE], code);
    assert.deepEqual(verifyToken(SECRET, cookies[SESSION_COOKIE], now), {
      ok: true,
      kind: "recipient",
      id: "people",
      exp: inAnHour,
    });
  }

  const byProgram = await postToken(post("/api/token", { code }));
  const agent_token = signToken(SECRET, "recipient", "program", inAnHour);
  assert.deepEqual(await byProgram.json(), { state: "revealed", agent_token, remaining: 1, expires_at: inAnHour });

  const byBrowser = await postToken(post("/api/token", undefined, { cookie: `${LINK_COOKIE}=${code}`, origin: ORIGIN }));
  assert.deepEqual(await byBrowser.json(), { state: "revealed", agent_token, remaining: 0, expires_at: inAnHour });

  assert.deepEqual(await (await postToken(post("/api/token", { code }))).json(), { state: "used_up" });
  assert.equal((await signIn({ code })).status, 200);
});

test("an expired, a wrong and a missing code are told apart", async () => {
  const expired = signHandoverCode(SECRET, link({ exp: now - 1 }));
  await refused(await signIn({ code: expired }), 401, "expired_credential");
  assert.deepEqual(await (await postToken(post("/api/token", { code: expired }))).json(), { state: "expired" });
  await refused(await signIn({ code: "wrong" }), 401, "invalid_credential");
  await refused(await postToken(post("/api/token", { code: "wrong" })), 401, "invalid_credential");
  await refused(await postToken(post("/api/token", undefined)), 401, "missing_credential");
  await refused(await signIn({}), 400, "invalid_request");
});

test("a token signs in its recipient or the owner and drops the link of before", async () => {
  for (const [kind, name] of [["recipient", SESSION_COOKIE], ["owner", OWNER_COOKIE]] as const) {
    const token = signToken(SECRET, kind, "someone", inAnHour);
    const response = await signIn({ token });
    assert.deepEqual(await response.json(), { kind });
    assert.deepEqual(cookiesOf(response), { [name]: token, [LINK_COOKIE]: "" });
  }
});

test("the code of a view opens the view alone, until its own id or its recipient's is revoked", async () => {
  const viewId = newViewId();
  const code = signViewCode(SECRET, { viewId, recipient: "watched", exp: inAnHour });
  const token = signToken(SECRET, "recipient", "watched", inAnHour);
  const asks = (credential: string) =>
    authenticateApi(post("/api/chat", {}, { authorization: `Bearer ${credential}` }), { from: "either" });

  const response = await signIn({ code });
  assert.deepEqual(await response.json(), { kind: "view" });
  assert.deepEqual(cookiesOf(response), { [VIEW_COOKIE]: code });
  const opened = { ok: true, recipient: "watched", exp: inAnHour };
  assert.deepEqual(await authenticateView(code), opened);

  assert.deepEqual(await asks(code), { ok: false, code: "invalid_credential" });
  const byCookie = post("/api/chat", {}, { cookie: `${VIEW_COOKIE}=${code}`, origin: ORIGIN });
  assert.deepEqual(await authenticateApi(byCookie, { from: "either" }), { ok: false, code: "missing_credential" });
  await refused(await postToken(post("/api/token", { code })), 401, "invalid_credential");

  for (const [id, chatGoesOn] of [[viewId, true], ["watched", false]] as const) {
    await store().setRevoked(id, true);
    await refused(await signIn({ code }), 403, "revoked_credential");
    assert.deepEqual(await authenticateView(code), { ok: false, code: "revoked_credential" });
    assert.equal((await asks(token)).ok, chatGoesOn);
    await store().setRevoked(id, false);
    assert.deepEqual(await authenticateView(code), opened);
  }
});

test("a cookie counts only with the Origin of this site", async () => {
  const code = signHandoverCode(SECRET, link());
  const token = signToken(SECRET, "recipient", "people", inAnHour);
  const session = { cookie: `${SESSION_COOKIE}=${token}` };
  const origins: Record<string, string>[] = [{}, { origin: "null" }, { origin: "https://other.example.com" }];
  for (const origin of origins) {
    await refused(await postSession(post("/api/session", { code }, origin)), 403, "origin_not_allowed");
    const byCookie = post("/api/token", undefined, { cookie: `${LINK_COOKIE}=${code}`, ...origin });
    await refused(await postToken(byCookie), 403, "origin_not_allowed");
    assert.deepEqual(await authenticateApi(post("/api/chat", {}, { ...session, ...origin }), { from: "either" }), {
      ok: false,
      code: "origin_not_allowed",
    });
  }
  const own = post("/api/chat", {}, { ...session, origin: ORIGIN });
  assert.deepEqual(await authenticateApi(own, { from: "either" }), {
    ok: true,
    recipient: "people",
    exp: inAnHour,
    token,
    via: "cookie",
  });
  assert.deepEqual(await authenticateApi(own, { from: "header" }), { ok: false, code: "missing_credential" });
});

test("a revoked id is refused everywhere until it is given back", async () => {
  const fields = link({ apiRecipient: "gone-program", webRecipient: "gone-people" });
  const code = signHandoverCode(SECRET, fields);
  const token = signToken(SECRET, "recipient", "gone-people", inAnHour);
  const bearer = () =>
    authenticateApi(post("/api/chat", {}, { authorization: `Bearer ${token}` }), { from: "either" });

  assert.equal(await store().setRevoked("gone-people", true), true);
  assert.equal(await store().setRevoked("gone-people", true), false);
  assert.equal(await store().setRevoked("gone-program", true), true);
  await refused(await signIn({ code }), 403, "revoked_credential");
  await refused(await signIn({ token }), 403, "revoked_credential");
  await refused(await postToken(post("/api/token", { code })), 403, "revoked_credential");
  assert.deepEqual(await bearer(), { ok: false, code: "revoked_credential" });
  assert.equal(await store().revealsUsed(fields.linkId), 0);

  assert.equal(await store().setRevoked("gone-people", false), true);
  assert.equal((await signIn({ code })).status, 200);
  assert.equal((await bearer()).ok, true);
});

test("a pause closes the gate until it is taken back", async () => {
  assert.equal(await store().setPaused(true), true);
  assert.deepEqual(await store().gate("people", Date.now()), { state: "paused" });
  assert.equal(await store().setPaused(false), true);
  assert.deepEqual(await store().gate("people", Date.now()), { state: "ok" });
});

test("the memory store is refused on Vercel, and so is a store of another name", () => {
  try {
    process.env.VERCEL = "1";
    assert.throws(() => store(), /AGENT_STORE/);
    delete process.env.VERCEL;
    process.env.AGENT_STORE = "disk";
    assert.throws(() => store(), /AGENT_STORE/);
  } finally {
    delete process.env.VERCEL;
    process.env.AGENT_STORE = "memory";
  }
});
