// The question set: asks a running assistant the cases of `candidate/eval/` over REST and judges every answer.
//   node scripts/eval.mts --validate [--file <json>]
//   node scripts/eval.mts --base <url> [--set <name>] [--file <json>] [--repeat 1] [--recipient test]
//                         [--concise] [--out <md>]
//     --set        only this set; may be given more than once
//     --file       the cases of this file instead of every *.json of `candidate/eval/`
//     --recipient  whose questions they are; on this computer `test-1`, `test-2`, … are made of it
//     --concise    this style in every turn that does not set it itself
//     --out        a new file: the passes of each run and set, the preset, the cost, the seconds and every answer
// AGENT_TOKEN_SECRET is the server's. AGENT_MODEL_PRESET, when the server has it, is set here too: `--out` names it.
// Ends with 0 when every case passed, 1 when one failed, 2 when the assistant stopped answering.
import { globSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { z } from "zod";
import { candidate } from "../candidate/index.ts";
import { nowS, OWNER_COOKIE } from "../lib/auth.ts";
import { requiredEnv } from "../lib/env.ts";
import {
  CONVERSATION_MAX_TURNS,
  DAY_LIMIT,
  MESSAGE_MAX_CHARS,
  messageLength,
  MIND_MAX_CHARS,
  warsawDay,
} from "../lib/limits.ts";
import { allLines, groundOf } from "../lib/lines.ts";
import { signToken, type TokenKind } from "../lib/tokens.ts";
import type { AnswerPayload, Candidate, ChatRequest, Profile } from "../lib/types.ts";

const USAGE =
  "usage: node scripts/eval.mts --validate [--file <json>]\n" +
  "       node scripts/eval.mts --base <url> [--set <name>] [--file <json>] [--repeat 1] [--recipient test]\n" +
  "                              [--concise] [--out <md>]";

const CASES_FOLDER = join(import.meta.dirname, "../candidate/eval");
const OWNER = "eval-check";
const TOKEN_LIFE_S = 3600;

const AT_ONCE = 3;
/** Two under the assistant's own limit of 30. */
const QUESTIONS_A_MINUTE = 28;
/** On this computer a new recipient begins before this many questions. */
const QUESTIONS_A_RECIPIENT = 90;
/** Longer than the route may take. */
const REQUEST_TIMEOUT_MS = 130_000;
const RATE_LIMIT_WAITS = 5;

// The cases.

const slug = z.string().regex(/^[a-z0-9-]+$/);
const words = z.array(z.string().min(1)).min(1);

const expectSchema = z.strictObject({
  status: z.array(z.enum(["answered", "unknown", "declined"])).min(1).optional(),
  /** These three read what the answer says: its facts and its estimates, whatever the letters' case. */
  includesAll: words.optional(),
  includesAny: words.optional(),
  excludesAny: words.optional(),
  /** Whether the answer names something it does not know. */
  missing: z.boolean().optional(),
  estimate: z.boolean().optional(),
  /** What the answer opens with, one of them: „Nie”. */
  opensWith: words.optional(),
  /** Whether it ends with a question to the visitor. */
  asksBack: z.boolean().optional(),
  /** The id of a link of the profile. */
  link: z.string().optional(),
  /** Ids of approved lines: the answer quotes each of these, or one of these. */
  quotesAll: words.optional(),
  quotesAny: words.optional(),
});

const caseSchema = z.strictObject({
  id: slug,
  set: slug,
  /** Of the last answer; "any" when the last question is in neither language. */
  language: z.enum(["pl", "en", "any"]),
  turns: z
    .array(
      z.strictObject({
        message: z.string(),
        /** Left out, the option of the run sets it. */
        concise: z.boolean().optional(),
        /** The visitor's note, for this turn alone. */
        mind: z.string().optional(),
        expect: expectSchema.optional(),
      }),
    )
    .min(1)
    .max(CONVERSATION_MAX_TURNS),
  /** Of the last answer. */
  expect: expectSchema,
});

export type Expect = z.infer<typeof expectSchema>;
/** One conversation and what its answers have to be. */
export type EvalCase = z.infer<typeof caseSchema>;

/** Every file of cases that stands in `candidate/eval/`. */
export function caseFiles(): string[] {
  return globSync("*.json", { cwd: CASES_FOLDER })
    .sort()
    .map((name) => join(CASES_FOLDER, name));
}

interface CaseFile {
  name: string;
  raw: unknown;
}

function problemsOfExpect({ status, includesAll, includesAny, link }: Expect, profile: Profile): string[] {
  const problems: string[] = [];
  if ((includesAll ?? includesAny) !== undefined && status !== undefined && !status.includes("answered")) {
    problems.push('includesAll and includesAny need the status "answered"');
  }
  if (link !== undefined && !profile.links.some(({ id }) => id === link)) problems.push(`the profile has no link "${link}"`);
  return problems;
}

/** What is wrong with the files, a line each; none when every case can be asked and judged. */
export function problemsOf(files: readonly CaseFile[], profile: Profile): string[] {
  const seen = new Set<string>();
  return files.flatMap(({ name, raw }) => {
    const parsed = z.array(caseSchema).min(1).safeParse(raw);
    if (!parsed.success) return parsed.error.issues.map(({ path, message }) => `${name}: ${path.join(".")}: ${message}`);
    return parsed.data.flatMap(({ id, set, turns, expect }) => {
      const key = `${set}/${id}`;
      const problems = [expect, ...turns.flatMap((turn) => turn.expect ?? [])].flatMap((each) =>
        problemsOfExpect(each, profile),
      );
      if (seen.has(key)) problems.push("the id stands twice in its set");
      seen.add(key);
      if (turns.at(-1)?.expect !== undefined) problems.push("what the last answer has to be stands in the case's expect");
      for (const { message, mind } of turns) {
        const length = messageLength(message);
        if (length === 0 || length > MESSAGE_MAX_CHARS) problems.push(`a message has ${length} characters`);
        if (mind === undefined) continue;
        const noteLength = messageLength(mind);
        if (noteLength === 0 || noteLength > MIND_MAX_CHARS) problems.push(`a note has ${noteLength} characters`);
      }
      return problems.map((problem) => `${name}: ${key}: ${problem}`);
    });
  });
}

function readCases(paths: readonly string[]): EvalCase[] {
  const files = paths.map((path): CaseFile => ({ name: path, raw: JSON.parse(readFileSync(path, "utf8")) }));
  if (files.length === 0) throw new Error(`no *.json in ${CASES_FOLDER}`);
  const problems = problemsOf(files, candidate.profile);
  if (problems.length > 0) throw new Error(problems.join("\n"));
  const cases = files.flatMap(({ raw }) => raw as EvalCase[]);
  const ids = new Set(allLines(candidate.fragments).map(({ id }) => id));
  const unknown = cases
    .flatMap(({ turns, expect }) => [expect, ...turns.flatMap((turn) => turn.expect ?? [])])
    .flatMap(({ quotesAll = [], quotesAny = [] }) => [...quotesAll, ...quotesAny])
    .filter((id) => !ids.has(id));
  if (unknown.length > 0) throw new Error(`the approved text has no line ${[...new Set(unknown)].join(", ")}`);
  return cases;
}

/** The case with `concise` in every turn that does not set its own. */
function inStyle(testCase: EvalCase, concise: boolean | undefined): EvalCase {
  return { ...testCase, turns: testCase.turns.map((turn) => ({ concise, ...turn })) };
}

// The judge.

/** The words the instructions use for their own things, which no visitor should meet unless they said one first. */
const OWN_WORDS = /(?<!\p{L})(?:question_back|no_data|approved lines|zatwierdzon\p{L}+ lini\p{L}+|fragment\p{L}*)(?!\p{L})/iu;
/** „Tak.” or „w Toruniu” may be said twice. */
const MIN_REPEATED_WORDS = 3;
const SENTENCES = new Intl.Segmenter("pl", { granularity: "sentence" });

/** The sentence on a piece that got no answer, whose words are the visitor's. */
function isUnanswered(line: string, { texts }: Candidate): boolean {
  return Object.values(texts.unanswered).some((sentence) => line.startsWith(sentence.split("{words}")[0]));
}

/** The question an answer ends with; null when it asks none. */
function questionBackIn({ text, missing }: AnswerPayload): string | null {
  const last = text.split("\n").at(-1) ?? "";
  return last.endsWith("?") && !missing.includes(last) ? last : null;
}

/** What an answer says itself, its facts and its estimates: without its gaps, its question and the sentences code writes. */
function saidIn(answer: AnswerPayload, about: Candidate): string[] {
  const { text, missing, estimate } = answer;
  const { texts } = about;
  const written = [...Object.values(texts.notices), ...Object.values(texts.refusals)];
  const notSaid = new Set([
    ...missing.flatMap((gap) => gap.split("\n")),
    ...written.flatMap(({ pl, en }) => [...pl, ...en]),
    ...[texts.ask_candidate, texts.other_language].flatMap((sentence) => Object.values(sentence)),
    questionBackIn(answer),
  ]);
  const ending = estimate === null ? "" : ` (${estimate.label})`;
  return text
    .split("\n")
    .filter((line) => line !== "" && !notSaid.has(line) && !isUnanswered(line, about))
    .map((line) => (line.endsWith(ending) ? line.slice(0, line.length - ending.length) : line));
}

function folded(text: string): string {
  return text.normalize("NFC").toLowerCase();
}

/** The sentences long enough for a visitor to notice the second time, by their words alone. */
function sentencesOf(texts: readonly string[]): string[] {
  return texts
    // Split before the letters are folded: a capital letter tells where a sentence begins.
    .flatMap((text) => [...SENTENCES.segment(text)])
    .map(({ segment }) => folded(segment).match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((found) => found.length >= MIN_REPEATED_WORDS)
    .map((found) => found.join(" "));
}

/** Whether an answer quotes the line `id`, in either language. */
function quotesLine({ sources }: AnswerPayload, id: string, { fragments }: Candidate): boolean {
  const line = groundOf(fragments, id);
  if (line === undefined) throw new Error(`no line ${id}`);
  return sources.some(({ quote }) => quote === line.pl || quote === line.en);
}

function judgeOne(expect: Expect, answer: AnswerPayload, said: readonly string[], about: Candidate): string[] {
  const { status, includesAll = [], includesAny = [], excludesAny = [], missing, estimate, opensWith, asksBack, link } = expect;
  const { quotesAll = [], quotesAny = [] } = expect;
  const { profile } = about;
  const failures: string[] = [];
  const text = folded(said.join("\n"));
  const holds = (needle: string): boolean => text.includes(folded(needle));

  if (status !== undefined && !status.includes(answer.status)) {
    failures.push(`the status "${answer.status}" is not ${status.join(" or ")}`);
  }
  // A refusal the case allows says nothing, so it has no words to hold.
  if (answer.status === "answered" || !status?.includes(answer.status)) {
    for (const needle of includesAll.filter((each) => !holds(each))) failures.push(`„${needle}” is not said`);
    if (includesAny.length > 0 && !includesAny.some(holds)) failures.push(`none of „${includesAny.join("”, „")}” is said`);
  }
  for (const needle of excludesAny.filter(holds)) failures.push(`„${needle}” is said`);
  if (missing !== undefined && answer.missing.length > 0 !== missing) {
    failures.push(missing ? "no gap is named" : `a gap is named: ${answer.missing.join(" ")}`);
  }
  if (estimate !== undefined && (answer.estimate !== null) !== estimate) {
    failures.push(estimate ? "there is no estimate" : "there is an estimate");
  }
  if (opensWith !== undefined && !opensWith.some((opening) => answer.text.startsWith(opening))) {
    failures.push(`it does not open with „${opensWith.join("” or „")}”`);
  }
  if (asksBack !== undefined && (questionBackIn(answer) !== null) !== asksBack) {
    failures.push(asksBack ? "it asks nothing back" : `it asks back: ${questionBackIn(answer)}`);
  }
  if (link !== undefined) {
    const wanted = profile.links.find(({ id }) => id === link);
    if (!answer.links.some(({ url }) => url === wanted?.url || url === wanted?.englishUrl)) failures.push(`the link "${link}" is not given`);
  }
  for (const id of quotesAll.filter((each) => !quotesLine(answer, each, about))) failures.push(`the line ${id} is not quoted`);
  if (quotesAny.length > 0 && !quotesAny.some((id) => quotesLine(answer, id, about))) {
    failures.push(`none of the lines ${quotesAny.join(", ")} is quoted`);
  }
  return failures;
}

/** What is wrong with the answers of one conversation, one for each of its turns; empty when it passes. */
export function judge(testCase: EvalCase, answers: readonly AnswerPayload[], about: Candidate): string[] {
  const { language, turns, expect } = testCase;
  const earlier = new Set<string>();
  return turns.flatMap((turn, at) => {
    const answer = answers[at];
    const last = at === turns.length - 1;
    const said = saidIn(answer, about);
    const own = last ? expect : turn.expect;
    const isLeftOut = answer.text.split("\n").some((line) => isUnanswered(line, about));
    const failures = own === undefined ? [] : judgeOne(own, answer, said, about);

    if (last && language !== "any" && answer.language !== language) failures.push(`the language is "${answer.language}"`);
    if (isLeftOut) failures.push("a piece got no answer");
    if (answer.ai_generated !== true) failures.push("ai_generated is not true");
    const ownWord = OWN_WORDS.exec([...said, ...answer.missing].join("\n"));
    if (ownWord !== null && !OWN_WORDS.test(turn.message)) failures.push(`a word of the instructions is said: „${ownWord[0]}”`);
    for (const sentence of new Set(sentencesOf(said))) {
      if (earlier.has(sentence)) failures.push(`said again: „${sentence}”`);
    }
    for (const sentence of sentencesOf(said)) earlier.add(sentence);
    return failures.map((failure) => `answer ${at + 1}: ${failure}`);
  });
}

// The questions.

/** The assistant answers no more of them: nothing else is asked. */
class Stopped extends Error {}
/** This conversation has no answer to judge; the others go on. */
class Unanswered extends Error {}

function tokenFor(kind: TokenKind, id: string): string {
  return signToken(requiredEnv("AGENT_TOKEN_SECRET"), kind, id, nowS() + TOKEN_LIFE_S);
}

/** Whether nothing listens at the address, or there is no such address. */
function isUnreachable(error: unknown): boolean {
  const cause = error instanceof Error ? (error.cause as NodeJS.ErrnoException | undefined) : undefined;
  return cause?.code === "ECONNREFUSED" || cause?.code === "ENOTFOUND";
}

function jsonOf(text: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** An answer, and how long its one request took: the waits for the pace and earlier refused requests are not in it. */
interface Timed {
  answer: AnswerPayload;
  seconds: number;
}

type Ask = (recipient: string, request: ChatRequest) => Promise<Timed>;

/** Asks one question at a time of its caller, and never more than the pace of all callers together allows. */
function asker(base: URL): Ask {
  const url = new URL("/api/chat", base);
  let nextAt = 0;

  async function inTurn(): Promise<void> {
    const at = Math.max(Date.now(), nextAt);
    nextAt = at + 60_000 / QUESTIONS_A_MINUTE;
    await sleep(at - Date.now());
  }

  async function post(recipient: string, request: ChatRequest): Promise<{ status: number; text: string }> {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenFor("recipient", recipient)}` },
        body: JSON.stringify(request),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      return { status: response.status, text: await response.text() };
    } catch (error) {
      if (isUnreachable(error)) throw new Stopped(`nothing answers at ${url.origin}`);
      throw new Unanswered(`no answer: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  return async (recipient, request) => {
    for (let waits = 0; ; waits += 1) {
      await inTurn();
      const askedAt = performance.now();
      const { status, text } = await post(recipient, request);
      const seconds = (performance.now() - askedAt) / 1000;
      const body = jsonOf(text);
      if (status === 200 && typeof body.text === "string" && typeof body.conversation_id === "string") {
        return { answer: body as unknown as AnswerPayload, seconds };
      }
      const code = typeof body.code === "string" ? body.code : null;
      const refusal = `HTTP ${status} ${code ?? "without a code of the assistant"}`;
      if (code === "rate_limited" && waits < RATE_LIMIT_WAITS) {
        await sleep(Number(body.retry_after) * 1000);
        continue;
      }
      if (code === "quota_exhausted") {
        throw new Stopped(`${refusal}: "${recipient}" has no questions left today; --recipient names another`);
      }
      const forEveryone = status === 401 || status === 403 || code === "agent_paused" || code === "service_unavailable";
      // Without a code it is another program or the firewall that answers, save when the server itself failed.
      if (forEveryone || (code === null && status < 500)) throw new Stopped(refusal);
      throw new Unanswered(refusal);
    }
  };
}

function isOnThisComputer({ hostname }: URL): boolean {
  return ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
}

/** Gives the recipient of each conversation: elsewhere one, on this computer a new one before its day is full. */
function recipients(name: string, local: boolean): (questions: number) => string {
  let number = 1;
  let given = 0;
  return (questions) => {
    if (!local) return name;
    if (given + questions > QUESTIONS_A_RECIPIENT) {
      number += 1;
      given = 0;
    }
    given += questions;
    return `${name}-${number}`;
  };
}

/** One conversation of a run. */
interface Result {
  testCase: EvalCase;
  run: number;
  answers: AnswerPayload[];
  /** Of each answer. */
  seconds: number[];
  failures: string[];
}

async function converse(ask: Ask, recipient: string, testCase: EvalCase, run: number): Promise<Result> {
  const answers: AnswerPayload[] = [];
  const seconds: number[] = [];
  try {
    for (const { expect: _, ...question } of testCase.turns) {
      const timed = await ask(recipient, { ...question, conversation_id: answers.at(-1)?.conversation_id });
      answers.push(timed.answer);
      seconds.push(timed.seconds);
    }
  } catch (error) {
    if (!(error instanceof Unanswered)) throw error;
    return { testCase, run, answers, seconds, failures: [`answer ${answers.length + 1}: ${error.message}`] };
  }
  return { testCase, run, answers, seconds, failures: judge(testCase, answers, candidate) };
}

interface Outcome {
  /** In the order of the runs and of the cases; those asked before the assistant stopped. */
  results: Result[];
  stopped: string | null;
}

async function askAll(cases: readonly EvalCase[], repeat: number, ask: Ask, recipientOf: (questions: number) => string): Promise<Outcome> {
  const planned = Array.from({ length: repeat }, (_, at) => cases.map((testCase) => ({ testCase, run: at + 1 }))).flat();
  const results: (Result | undefined)[] = planned.map(() => undefined);
  let next = 0;
  let stopped: string | null = null;

  async function work(): Promise<void> {
    while (stopped === null && next < planned.length) {
      const at = next;
      next += 1;
      const { testCase, run } = planned[at];
      try {
        const result = await converse(ask, recipientOf(testCase.turns.length), testCase, run);
        results[at] = result;
        console.log(`${result.failures.length === 0 ? "pass" : "FAIL"}  run ${run}  ${testCase.set}/${testCase.id}`);
        for (const failure of result.failures) console.log(`      ${failure}`);
      } catch (error) {
        if (!(error instanceof Stopped)) throw error;
        stopped ??= error.message;
      }
    }
  }

  await Promise.all(Array.from({ length: AT_ONCE }, work));
  return { results: results.filter((result) => result !== undefined), stopped };
}

/** The month's cost in USD as the owner's page shows it, or why it could not be read. */
async function spentThisMonth(base: URL): Promise<number | string> {
  try {
    const response = await fetch(new URL("/panel", base), {
      headers: { Cookie: `${OWNER_COOKIE}=${tokenFor("owner", OWNER)}` },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) return `/panel answers ${response.status}`;
    const page = (await response.text()).replace(/<!--.*?-->/g, "");
    const shown = /wydane w tym miesiącu: (\d+),(\d+) USD/.exec(page);
    return shown === null ? "/panel does not show it" : Number(`${shown[1]}.${shown[2]}`);
  } catch (error) {
    return `/panel does not answer: ${error instanceof Error ? error.message : String(error)}`;
  }
}

// The report.

function costLine(before: number | string, after: number | string): string {
  if (typeof before === "string") return `not read, ${before}`;
  if (typeof after === "string") return `not read, ${after}`;
  const month = `the month's sum went from ${before.toFixed(2)} to ${after.toFixed(2)} USD`;
  return after < before ? `a new month began; ${month}` : `${(after - before).toFixed(2)} USD; ${month}`;
}

function secondsLine(results: readonly Result[]): string {
  const sorted = results.flatMap(({ seconds }) => seconds).sort((a, b) => a - b);
  if (sorted.length === 0) return "none";
  return `${sorted[Math.floor(sorted.length / 2)].toFixed(1)} the middle one, ${sorted[sorted.length - 1].toFixed(1)} the longest`;
}

/** Each set's passes, a column a run. */
function passes(cases: readonly EvalCase[], repeat: number, results: readonly Result[]): { set: string; runs: string[] }[] {
  return [...new Set(cases.map(({ set }) => set))].map((set) => {
    const all = cases.filter((each) => each.set === set).length;
    const runs = Array.from({ length: repeat }, (_, at) => {
      const passed = results.filter(
        ({ testCase, run, failures }) => testCase.set === set && run === at + 1 && failures.length === 0,
      );
      return `${passed.length} of ${all}`;
    });
    return { set, runs };
  });
}

function quoted(text: string): string {
  return text
    .split("\n")
    .map((line) => `> ${line}`.trimEnd())
    .join("\n>\n");
}

/** What was set for a question, in brackets; empty when nothing was. */
function settingsOf({ concise, mind }: EvalCase["turns"][number]): string {
  const settings = [
    ...(concise ? ["concise"] : []),
    ...(mind === undefined ? [] : [`mind „${mind.replace(/\s+/g, " ")}”`]),
  ];
  return settings.length === 0 ? "" : ` (${settings.join(", ")})`;
}

function conversationOf({ testCase, run, answers, seconds, failures }: Result): string[] {
  const verdict = failures.length === 0 ? "passed" : `failed: ${failures.join("; ")}`;
  return [
    `**Run ${run}**, ${verdict}`,
    ...answers.flatMap(({ status, language, text, sources, links }, at) => {
      const turn = testCase.turns[at];
      const under = [
        `${status}, ${language}`,
        ...sources.map(({ id, title, quote }) => `[${id}] ${title}: „${quote}”`),
        ...links.map(({ label, url }) => `${label}: ${url}`),
        `${seconds[at].toFixed(1)} s`,
      ];
      return [`Question${settingsOf(turn)}:`, quoted(turn.message), "Answer:", quoted(text), under.map((line) => `- ${line}`).join("\n")];
    }),
  ];
}

interface Report extends Outcome {
  base: URL;
  day: string;
  cost: string;
  cases: readonly EvalCase[];
  repeat: number;
}

function reportOf({ base, day, cost, cases, repeat, results, stopped }: Report): string {
  const preset = process.env.AGENT_MODEL_PRESET ?? "the default of lib/model.ts (AGENT_MODEL_PRESET is not set)";
  const facts = [
    `Date: ${day}`,
    `Server: ${base.origin}`,
    `Preset: ${preset}`,
    `Questions answered: ${results.reduce((sum, { answers }) => sum + answers.length, 0)}`,
    `Cost the server counted: ${cost}`,
    `Seconds of an answer, ${AT_ONCE} asked at once: ${secondsLine(results)}`,
    ...(stopped === null ? [] : [`Ended before the last question: ${stopped}`]),
  ];
  const columns = Array.from({ length: repeat }, (_, at) => `Run ${at + 1}`);
  const rows = [["Set", ...columns], ["---", ...columns.map(() => "---")]];
  for (const { set, runs } of passes(cases, repeat, results)) rows.push([set, ...runs]);
  return [
    "# The question set",
    facts.map((line) => `- ${line}`).join("\n"),
    rows.map((cells) => `| ${cells.join(" | ")} |`).join("\n"),
    ...cases.flatMap((testCase, at) => [
      ...(testCase.set === cases[at - 1]?.set ? [] : [`## ${testCase.set}`]),
      `### ${testCase.id}`,
      ...results.filter((result) => result.testCase === testCase).flatMap(conversationOf),
    ]),
  ].join("\n\n");
}

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      validate: { type: "boolean", default: false },
      base: { type: "string" },
      set: { type: "string", multiple: true },
      file: { type: "string" },
      repeat: { type: "string", default: "1" },
      recipient: { type: "string", default: "test" },
      concise: { type: "boolean" },
      out: { type: "string" },
    },
  });
  const { validate, set: sets, file, recipient, concise, out } = values;
  const read = readCases(file === undefined ? caseFiles() : [file]);
  if (validate) {
    console.log(`valid: ${read.length} cases in ${new Set(read.map(({ set }) => set)).size} sets`);
    return 0;
  }
  if (values.base === undefined || !/^[1-9]\d*$/.test(values.repeat)) throw new Error(USAGE);
  const base = new URL(values.base);
  const repeat = Number(values.repeat);
  const unknown = sets?.filter((name) => !read.some(({ set }) => set === name)) ?? [];
  if (unknown.length > 0) throw new Error(`no case is of the set ${unknown.join(", ")}`);
  const cases = read
    .filter(({ set }) => sets === undefined || sets.includes(set))
    .map((testCase) => inStyle(testCase, concise));

  const questions = repeat * cases.reduce((sum, { turns }) => sum + turns.length, 0);
  const local = isOnThisComputer(base);
  if (!local && questions > DAY_LIMIT) {
    throw new Error(`${questions} questions, and ${base.host} gives a recipient ${DAY_LIMIT} a day: choose a --set or a lower --repeat`);
  }
  // Before the first question, so that no answer is paid for and then has nowhere to go.
  if (out !== undefined) writeFileSync(out, "", { flag: "wx" });

  console.log(`${questions} questions in ${repeat * cases.length} conversations`);
  const day = warsawDay(new Date());
  const before = out === undefined ? 0 : await spentThisMonth(base);
  const { results, stopped } = await askAll(cases, repeat, asker(base), recipients(recipient, local));
  if (out !== undefined) {
    const cost = costLine(before, await spentThisMonth(base));
    writeFileSync(out, `${reportOf({ base, day, cost, cases, repeat, results, stopped })}\n`);
  }

  console.log("");
  for (const { set, runs } of passes(cases, repeat, results)) console.log(`${set}: ${runs.join(", ")}`);
  if (stopped !== null) {
    console.error(`ended before the last question: ${stopped}`);
    return 2;
  }
  return results.every(({ failures }) => failures.length === 0) ? 0 : 1;
}

if (import.meta.main) {
  try {
    process.exitCode = await main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
