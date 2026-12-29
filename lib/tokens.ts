import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const MIN_SECRET_LENGTH = 32;
const MAX_REVEALS = 99;
const ID_PATTERN = /^[a-z0-9-]{1,32}$/;
const EXP_PATTERN = /^\d{10}$/;
const LINK_ID_PATTERN = /^[A-Za-z0-9_-]{16}$/;
const TOKEN_PATTERN = /^(rec|own)_([a-z0-9-]{1,32})\.(\d{10})\.([A-Za-z0-9_-]{43})$/;
const HANDOVER_PATTERN =
  /^h_([A-Za-z0-9_-]{16})\.([a-z0-9-]{1,32})\.([a-z0-9-]{1,32})\.([1-9][0-9]?)\.(\d{10})\.([A-Za-z0-9_-]{43})$/;
const VIEW_PATTERN = /^v_([a-z0-9-]{1,32})\.([a-z0-9-]{1,32})\.(\d{10})\.([A-Za-z0-9_-]{43})$/;

export type TokenKind = "recipient" | "owner";
export type VerifyFailure = "malformed" | "bad_signature" | "expired";

export type VerifiedToken =
  | { ok: true; kind: TokenKind; id: string; exp: number }
  | { ok: false; reason: VerifyFailure };

/** What the code of a link holds: whom it signs in, whose token it gives to a program, and how many times. */
export interface HandoverFields {
  linkId: string;
  apiRecipient: string;
  webRecipient: string;
  reveals: number;
  exp: number;
}

export type VerifiedHandover =
  | ({ ok: true } & HandoverFields)
  | { ok: false; reason: VerifyFailure };

/** What the code of a view holds: its own id, by which it alone is revoked, and whose conversations it shows. */
export interface ViewFields {
  viewId: string;
  recipient: string;
  exp: number;
}

export type VerifiedView = ({ ok: true } & ViewFields) | { ok: false; reason: VerifyFailure };

const PREFIX: Record<TokenKind, "rec" | "own"> = { recipient: "rec", owner: "own" };

function requireSecret(secret: string): void {
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`token secret must be at least ${MIN_SECRET_LENGTH} characters`);
  }
}

function sign(secret: string, body: string): string {
  return createHmac("sha256", secret).update(body).digest("base64url");
}

// Compares the two base64url strings, not the decoded bytes: four spellings of the last character decode to the same
// bytes.
function signatureMatches(secret: string, body: string, given: string): boolean {
  const expected = Buffer.from(sign(secret, body), "utf8");
  const actual = Buffer.from(given, "utf8");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** What is wrong with a credential of the right form, null when nothing is: its signature first, then its end. */
function failureOf(
  secret: string,
  raw: string,
  { signature, exp, nowS }: { signature: string; exp: number; nowS: number },
): Exclude<VerifyFailure, "malformed"> | null {
  if (!signatureMatches(secret, raw.slice(0, raw.length - signature.length - 1), signature)) return "bad_signature";
  return nowS > exp ? "expired" : null;
}

function expString(exp: number): string {
  const text = String(exp);
  if (!Number.isInteger(exp) || !EXP_PATTERN.test(text)) {
    throw new Error("exp must be a ten-digit Unix time in seconds");
  }
  return text;
}

function requireId(id: string, what: string): void {
  if (!ID_PATTERN.test(id)) throw new Error(`${what} is outside [a-z0-9-]{1,32}`);
}

export function signToken(secret: string, kind: TokenKind, id: string, exp: number): string {
  requireSecret(secret);
  requireId(id, "id");
  const body = `${PREFIX[kind]}_${id}.${expString(exp)}`;
  return `${body}.${sign(secret, body)}`;
}

export function verifyToken(secret: string, raw: string, nowS: number): VerifiedToken {
  requireSecret(secret);
  const match = TOKEN_PATTERN.exec(raw);
  if (!match) return { ok: false, reason: "malformed" };
  const [, prefix, id, expText, signature] = match;
  const exp = Number(expText);
  const reason = failureOf(secret, raw, { signature, exp, nowS });
  if (reason !== null) return { ok: false, reason };
  return { ok: true, kind: prefix === PREFIX.recipient ? "recipient" : "owner", id, exp };
}

export function newLinkId(): string {
  return randomBytes(12).toString("base64url");
}

export function signHandoverCode(secret: string, fields: HandoverFields): string {
  requireSecret(secret);
  if (!LINK_ID_PATTERN.test(fields.linkId)) throw new Error("linkId is outside [A-Za-z0-9_-]{16}");
  requireId(fields.apiRecipient, "apiRecipient");
  requireId(fields.webRecipient, "webRecipient");
  if (!Number.isInteger(fields.reveals) || fields.reveals < 1 || fields.reveals > MAX_REVEALS) {
    throw new Error(`reveals must be an integer from 1 to ${MAX_REVEALS}`);
  }
  const body = `h_${fields.linkId}.${fields.apiRecipient}.${fields.webRecipient}.${fields.reveals}.${expString(fields.exp)}`;
  return `${body}.${sign(secret, body)}`;
}

export function verifyHandoverCode(secret: string, raw: string, nowS: number): VerifiedHandover {
  requireSecret(secret);
  const match = HANDOVER_PATTERN.exec(raw);
  if (!match) return { ok: false, reason: "malformed" };
  const [, linkId, apiRecipient, webRecipient, revealsText, expText, signature] = match;
  const exp = Number(expText);
  const reason = failureOf(secret, raw, { signature, exp, nowS });
  if (reason !== null) return { ok: false, reason };
  return { ok: true, linkId, apiRecipient, webRecipient, reveals: Number(revealsText), exp };
}

/** Of the characters a revoked id may hold. */
export function newViewId(): string {
  return `view-${randomBytes(8).toString("hex")}`;
}

export function isViewCode(code: string): boolean {
  return code.startsWith("v_");
}

export function signViewCode(secret: string, { viewId, recipient, exp }: ViewFields): string {
  requireSecret(secret);
  requireId(viewId, "viewId");
  requireId(recipient, "recipient");
  const body = `v_${viewId}.${recipient}.${expString(exp)}`;
  return `${body}.${sign(secret, body)}`;
}

export function verifyViewCode(secret: string, raw: string, nowS: number): VerifiedView {
  requireSecret(secret);
  const match = VIEW_PATTERN.exec(raw);
  if (!match) return { ok: false, reason: "malformed" };
  const [, viewId, recipient, expText, signature] = match;
  const exp = Number(expText);
  const reason = failureOf(secret, raw, { signature, exp, nowS });
  if (reason !== null) return { ok: false, reason };
  return { ok: true, viewId, recipient, exp };
}
