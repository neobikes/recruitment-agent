import { Redis } from "@upstash/redis";
import { z } from "zod";
import { requiredEnv } from "./env.ts";
import { KEYS } from "./keys.ts";
import { CONVERSATION_TTL_S, MINUTE_LIMIT } from "./limits.ts";
import { placeKey, placesOf } from "./ratings.ts";
import { PLAIN } from "./style.ts";
import type {
  Answer,
  Conversation,
  RatedPlace,
  Rating,
  Ratings,
  Restyled,
  Style,
  Turn,
} from "./types.ts";

/** The store did not answer, or holds what it should not. It never carries the original error. */
export class StoreUnavailable extends Error {
  constructor() {
    super("store unavailable");
    this.name = "StoreUnavailable";
  }
}

const MINUTE_WINDOW_MS = 60_000;
const DAY_COUNTER_TTL_S = 172_800;
/** 70 days: the counter outlives its month. */
const SPEND_TTL_S = 6_048_000;
/** Longer than the longest a route of a turn may run. */
const LOCK_TTL_MS = 150_000;
const LIST_LIMIT = 200;

export type GateResult =
  | { state: "ok" }
  | { state: "paused" }
  | { state: "limited"; retryAfterS: number };

export interface LoadedConversations {
  conversations: Conversation[];
  /** The ids of those still kept whose record cannot be read. */
  unreadable: string[];
}

/** The newest conversations, at most `LIST_LIMIT` with the unreadable ones, newest first. */
export interface ConversationList extends LoadedConversations {
  /** Whether an older conversation, still kept, lies beyond the list. */
  cut: boolean;
}

/** Whose money, and of which month and day, a cost is counted to. */
export interface SpendPeriod {
  month: string;
  recipient: string;
  day: string;
}

export interface Store {
  /** Returns whether it changed anything. */
  setPaused(on: boolean): Promise<boolean>;
  isRevoked(id: string): Promise<boolean>;
  /** Returns whether it changed anything. */
  setRevoked(id: string, on: boolean): Promise<boolean>;
  /** The pause, then the minute's limit; "ok" takes one place in the minute. */
  gate(recipient: string, nowMs: number): Promise<GateResult>;
  /** Counts one question of the day and returns how many there are. */
  takeDaySlot(recipient: string, day: string): Promise<number>;
  spentMicroUsd(month: string): Promise<number>;
  spentToday(recipient: string, day: string): Promise<number>;
  /** Counts a cost to the month and to the recipient's day, both or neither. */
  addSpend(period: SpendPeriod, micro: number): Promise<void>;
  createConversation(conversation: Conversation, nowMs: number): Promise<void>;
  loadConversation(id: string): Promise<Conversation | null>;
  /** Those of `ids` that are still kept, in the same order. */
  loadConversations(ids: readonly string[]): Promise<LoadedConversations>;
  /** Returns false when the record expired in the meantime. */
  saveConversation(conversation: Conversation): Promise<boolean>;
  /** Deletes the record, the ratings of its answers and the marks of the mails about its turns. */
  deleteConversation(conversation: Conversation): Promise<void>;
  /** Throws, as `listConversationsOf` does, when it holds records and none of them can be read. */
  listConversations(): Promise<ConversationList>;
  listConversationsOf(recipient: string): Promise<ConversationList>;
  /** Replaces the rating of the same place; it ends at `endS`. */
  saveRating(place: RatedPlace, rating: Rating, endS: number): Promise<void>;
  deleteRating(place: RatedPlace): Promise<void>;
  /** Without those whose record cannot be read. */
  loadRatings(places: readonly RatedPlace[]): Promise<Ratings>;
  /** Marks that a mail about this turn goes out; returns false when one already has. The mark ends at `endS`. */
  markNotified(conversationId: string, turn: number, endS: number): Promise<boolean>;
  /** The same of the first question of a day. */
  markDayNotified(recipient: string, day: string): Promise<boolean>;
  /** Returns false when another turn holds the lock. */
  lockConversation(id: string): Promise<boolean>;
  unlockConversation(id: string): Promise<void>;
  /** Counts one reveal of a link and returns how many there are. */
  takeReveal(linkId: string, expS: number): Promise<number>;
  revealsUsed(linkId: string): Promise<number>;
}

// A record written before a field was kept lacks it: the field's default says what such a record means. A turn and a
// conversation keep the fields that no version writes any more, for the version before this one still reads them: the way
// back is a revert, and both run side by side while one takes over from the other.

const styleSchema = z.object({ concise: z.boolean(), friendly: z.boolean() }) satisfies z.ZodType<Style>;

const indicesSchema = z.array(z.array(z.number().int().nonnegative()));

const answerSchema = z.object({
  status: z.enum(["answered", "unknown", "declined"]),
  language: z.enum(["pl", "en"]),
  opening: z.array(z.string()).default([]),
  points: z.array(z.string()),
  estimates: z.array(z.string()),
  missing: z.array(z.string()),
  open: z.array(z.string()).optional(),
  notices: z.array(z.string()),
  question_back: z.string().nullable().default(null),
  order: z
    .array(z.object({ kind: z.enum(["points", "estimates", "missing"]), index: z.number().int().nonnegative() }))
    .nullable()
    .default(null),
  next: z.array(z.string()).nullable().default(null),
  sources: z.array(
    z.object({
      id: z.number().int(),
      title: z.string(),
      kind: z.enum(["fact", "limitation"]),
      quote: z.string(),
      original: z.string().optional(),
    }),
  ),
  grounds: z.object({ points: indicesSchema, estimates: indicesSchema }).nullable().default(null),
  links: z.array(z.object({ label: z.string(), url: z.string() })),
  process: z.record(z.string(), z.unknown()).nullable(),
  text: z.string(),
}) satisfies z.ZodType<Answer>;

const secondsSchema = z.number().nonnegative().nullable().default(null);

const restyledSchema = z.object({
  style: styleSchema,
  answer: answerSchema,
  costMicroUsd: z.number().int().nonnegative(),
  seconds: secondsSchema,
}) satisfies z.ZodType<Restyled>;

const turnSchema = z.looseObject({
  at: z.string(),
  mode: z.enum(["chat", "process"]),
  question: z.string(),
  style: styleSchema.default(PLAIN),
  mind: z.string().nullable().default(null),
  answer: answerSchema,
  restyled: z.array(restyledSchema).default([]),
  costMicroUsd: z.number().int().nonnegative(),
  seconds: secondsSchema,
  refusals: z.array(z.string()),
}) satisfies z.ZodType<Turn>;

const conversationSchema = z.looseObject({
  id: z.string(),
  recipient: z.string(),
  channel: z.enum(["web", "api", "mcp", "a2a"]),
  createdAt: z.string(),
  turns: z.array(turnSchema),
  costMicroUsd: z.number().int().nonnegative(),
}) satisfies z.ZodType<Conversation>;

const ratingSchema = z.object({
  thumb: z.enum(["up", "down"]),
  comment: z.string().nullable(),
  at: z.string(),
}) satisfies z.ZodType<Rating>;

// A record that fails its schema is a broken store; the parse error is dropped because its message can quote part of a
// question.
function parsed<T>(schema: z.ZodType<T>, raw: string): T {
  try {
    return schema.parse(JSON.parse(raw));
  } catch {
    throw new StoreUnavailable();
  }
}

/** What `read` gives of one record among many; null when it cannot be read, which the log then says of `name` alone. */
function readOrLog<T>(what: string, name: string, read: () => T): T | null {
  try {
    return read();
  } catch (error) {
    if (!(error instanceof StoreUnavailable)) throw error;
    console.error(`a stored ${what} cannot be read:`, name);
    return null;
  }
}

/** What stood in place of an example of the process mode that failed; the versions that had the mode kept it as a gap. */
const FAILED_EXAMPLE: readonly string[] = [
  "Nie udało mi się ułożyć tego zgodnie z moimi zasadami. Opisz proces jeszcze raz, krócej.",
  "I couldn't put this together within my own rules. Describe the process again, shorter.",
];

/** An answer whose gaps are gaps about the candidate alone. */
function withoutFailedExample(answer: Answer): Answer {
  const [failed, missing] = [true, false].map((wanted) =>
    answer.missing.filter((text) => FAILED_EXAMPLE.includes(text) === wanted),
  );
  return failed.length === 0 ? answer : { ...answer, missing, notices: [...answer.notices, ...failed] };
}

function parseConversation(raw: string): Conversation {
  const conversation = parsed(conversationSchema, raw);
  return {
    ...conversation,
    turns: conversation.turns.map((turn) => ({
      ...turn,
      answer: withoutFailedExample(turn.answer),
      restyled: turn.restyled.map((version) => ({ ...version, answer: withoutFailedExample(version.answer) })),
    })),
  };
}

/** The record of a conversation. The version before this one refuses one without `process`, which was its running example. */
function recordOf(conversation: Conversation): string {
  return JSON.stringify({ process: null, ...conversation });
}

/** Every key that holds something of this conversation alone, but its lock. */
function keysOf(conversation: Conversation): string[] {
  const { id, turns } = conversation;
  return [
    KEYS.conversation(id),
    ...placesOf(conversation).map((place) => KEYS.rating(placeKey(place))),
    ...turns.map((_, turn) => KEYS.notified(id, turn)),
  ];
}

/** The conversations from the records of `ids`, in the same order, without those that are gone. */
function toConversations(ids: readonly string[], records: (string | null)[]): LoadedConversations {
  const loaded: LoadedConversations = { conversations: [], unreadable: [] };
  for (const [at, raw] of records.entries()) {
    if (raw === null) continue;
    const conversation = readOrLog("conversation", ids[at], () => parseConversation(raw));
    if (conversation === null) loaded.unreadable.push(ids[at]);
    else loaded.conversations.push(conversation);
  }
  return loaded;
}

/** The ratings from the records of `places`, in the same order. */
function toRatings(places: readonly RatedPlace[], records: (string | null)[]): Ratings {
  return Object.fromEntries(
    records.flatMap((raw, at) => {
      if (raw === null) return [];
      const key = placeKey(places[at]);
      const rating = readOrLog("rating", key, () => parsed(ratingSchema, raw));
      return rating === null ? [] : [[key, rating]];
    }),
  );
}

/**
 * The list from the newest ids, one past the limit, and their records. That one tells whether an older conversation is
 * still kept: ids of expired records stay in the index until the next new conversation prunes it, so the count of ids
 * says nothing, but a record's life starts with its score. The id of a deleted conversation stays there too, for the
 * database's user may not take a single one out: past the limit the list may then show fewer, and `cut` may miss an
 * older one.
 */
function toList(ids: readonly string[], records: (string | null)[]): ConversationList {
  const loaded = toConversations(ids, records.slice(0, LIST_LIMIT));
  if (loaded.conversations.length === 0 && loaded.unreadable.length > 0) throw new StoreUnavailable();
  return { ...loaded, cut: records.length > LIST_LIMIT && records[LIST_LIMIT] !== null };
}

function limited(oldestMs: number, nowMs: number): GateResult {
  return { state: "limited", retryAfterS: Math.max(1, Math.ceil((oldestMs + MINUTE_WINDOW_MS - nowMs) / 1000)) };
}

const GATE_SCRIPT = `
if redis.call('EXISTS', KEYS[1]) == 1 then return {2, 0} end
redis.call('ZREMRANGEBYSCORE', KEYS[2], 0, ARGV[1] - ARGV[2])
local n = redis.call('ZCARD', KEYS[2])
if n >= tonumber(ARGV[3]) then
  local o = redis.call('ZRANGE', KEYS[2], 0, 0, 'WITHSCORES')
  return {0, tonumber(o[2])}
end
redis.call('ZADD', KEYS[2], ARGV[1], ARGV[4])
redis.call('PEXPIRE', KEYS[2], ARGV[2])
return {1, 0}
`;

export function upstashStore(): Store {
  const client = new Redis({
    url: requiredEnv("UPSTASH_REDIS_REST_URL"),
    token: requiredEnv("UPSTASH_REDIS_REST_TOKEN"),
    automaticDeserialization: false,
    retry: { retries: 2, backoff: (n) => 100 * 2 ** n },
    signal: () => AbortSignal.timeout(5000),
  });

  // An Upstash error quotes the command, and a conversation's SET holds every question: the original error is dropped,
  // never chained as a cause.
  async function guarded<T>(operation: (r: Redis) => Promise<T>): Promise<T> {
    try {
      return await operation(client);
    } catch {
      throw new StoreUnavailable();
    }
  }

  const count = (key: string) =>
    guarded(async (r) => {
      const raw = await r.get<string>(key);
      return raw === null ? 0 : Number(raw);
    });

  /** The records of `keys`, in the same order. Redis refuses an MGET of no keys. */
  const recordsOf = async (keys: readonly string[]): Promise<(string | null)[]> =>
    keys.length === 0 ? [] : guarded((r) => r.mget<(string | null)[]>(...keys));

  const listOf = async (index: string): Promise<ConversationList> => {
    const ids = await guarded((r) => r.zrange<string[]>(index, 0, LIST_LIMIT, { rev: true }));
    return toList(ids, await recordsOf(ids.map((id) => KEYS.conversation(id))));
  };

  return {
    setPaused: (on) =>
      guarded(async (r) =>
        on ? (await r.set(KEYS.paused, "1", { nx: true })) !== null : (await r.del(KEYS.paused)) === 1,
      ),

    isRevoked: (id) => guarded(async (r) => (await r.sismember(KEYS.revoked, id)) === 1),

    setRevoked: (id, on) =>
      guarded(async (r) => (on ? await r.sadd(KEYS.revoked, id) : await r.srem(KEYS.revoked, id)) === 1),

    gate: (recipient, nowMs) =>
      guarded(async (r) => {
        const member = `${nowMs}-${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
        const [code, oldest] = await r.eval<[number, number, number, string], [number, number]>(
          GATE_SCRIPT,
          [KEYS.paused, KEYS.minute(recipient)],
          [nowMs, MINUTE_WINDOW_MS, MINUTE_LIMIT, member],
        );
        if (code === 2) return { state: "paused" };
        if (code === 0) return limited(oldest, nowMs);
        return { state: "ok" };
      }),

    takeDaySlot: (recipient, day) =>
      guarded(async (r) => {
        const key = KEYS.day(recipient, day);
        const [taken] = await r.multi().incr(key).expire(key, DAY_COUNTER_TTL_S).exec<[number, number]>();
        return taken;
      }),

    spentMicroUsd: (month) => count(KEYS.spend(month)),

    spentToday: (recipient, day) => count(KEYS.spendDay(recipient, day)),

    addSpend: ({ month, recipient, day }, micro) =>
      guarded(async (r) => {
        const monthKey = KEYS.spend(month);
        const dayKey = KEYS.spendDay(recipient, day);
        await r
          .multi()
          .incrby(monthKey, micro)
          .expire(monthKey, SPEND_TTL_S)
          .incrby(dayKey, micro)
          .expire(dayKey, DAY_COUNTER_TTL_S)
          .exec();
      }),

    createConversation: (conversation, nowMs) =>
      guarded(async (r) => {
        const { id, recipient } = conversation;
        const created = await r.set(KEYS.conversation(id), recordOf(conversation), {
          ex: CONVERSATION_TTL_S,
          nx: true,
        });
        if (created === null) throw new Error("conversation id collision");
        const own = KEYS.conversationsOf(recipient);
        const oldest = nowMs - CONVERSATION_TTL_S * 1000;
        await r
          .multi()
          .zadd(KEYS.conversations, { score: nowMs, member: id })
          .zremrangebyscore(KEYS.conversations, 0, oldest)
          .zadd(own, { score: nowMs, member: id })
          .zremrangebyscore(own, 0, oldest)
          .expire(own, CONVERSATION_TTL_S)
          .exec();
      }),

    loadConversation: async (id) => {
      const raw = await guarded((r) => r.get<string>(KEYS.conversation(id)));
      return raw === null ? null : parseConversation(raw);
    },

    loadConversations: async (ids) => toConversations(ids, await recordsOf(ids.map((id) => KEYS.conversation(id)))),

    saveConversation: (conversation) =>
      guarded(async (r) => {
        const key = KEYS.conversation(conversation.id);
        return (await r.set(key, recordOf(conversation), { xx: true, keepTtl: true })) !== null;
      }),

    deleteConversation: async (conversation) => {
      await guarded((r) => r.del(...keysOf(conversation)));
    },

    listConversations: () => listOf(KEYS.conversations),

    listConversationsOf: (recipient) => listOf(KEYS.conversationsOf(recipient)),

    saveRating: async (place, rating, endS) => {
      await guarded((r) => r.set(KEYS.rating(placeKey(place)), JSON.stringify(rating), { exat: endS }));
    },

    deleteRating: async (place) => {
      await guarded((r) => r.del(KEYS.rating(placeKey(place))));
    },

    loadRatings: async (places) =>
      toRatings(places, await recordsOf(places.map((place) => KEYS.rating(placeKey(place))))),

    markNotified: (conversationId, turn, endS) =>
      guarded(async (r) => (await r.set(KEYS.notified(conversationId, turn), "1", { nx: true, exat: endS })) !== null),

    markDayNotified: (recipient, day) =>
      guarded(
        async (r) => (await r.set(KEYS.notifiedDay(recipient, day), "1", { nx: true, ex: DAY_COUNTER_TTL_S })) !== null,
      ),

    lockConversation: (id) =>
      guarded(async (r) => (await r.set(KEYS.lock(id), "1", { nx: true, px: LOCK_TTL_MS })) !== null),

    unlockConversation: async (id) => {
      await guarded((r) => r.del(KEYS.lock(id)));
    },

    takeReveal: (linkId, expS) =>
      guarded(async (r) => {
        const key = KEYS.handover(linkId);
        const [taken] = await r.multi().incr(key).expireat(key, expS).exec<[number, number]>();
        return taken;
      }),

    revealsUsed: (linkId) => count(KEYS.handover(linkId)),
  };
}

interface MemoryState {
  /** `endsAtMs` is Infinity for a value that does not expire. */
  values: Map<string, { value: string; endsAtMs: number }>;
  revoked: Set<string>;
  /** The questions of the last minute, oldest first, by recipient. */
  minutes: Map<string, number[]>;
  /** The time each conversation began and whose it is, by its id. */
  conversations: Map<string, { at: number; recipient: string }>;
}

// On `globalThis`, because a server loads this module once for each route.
const shared = globalThis as typeof globalThis & { agentMemoryStore?: MemoryState };

/** The same behaviour in one process: nothing outlives it. */
export function memoryStore(): Store {
  const state: MemoryState = (shared.agentMemoryStore ??= {
    values: new Map(),
    revoked: new Set(),
    minutes: new Map(),
    conversations: new Map(),
  });

  function read(key: string): { value: string; endsAtMs: number } | null {
    const entry = state.values.get(key);
    if (entry === undefined) return null;
    if (entry.endsAtMs > Date.now()) return entry;
    state.values.delete(key);
    return null;
  }

  /** Writes only a key that is not there; returns whether it wrote. */
  function writeNew(key: string, value: string, endsAtMs: number): boolean {
    if (read(key) !== null) return false;
    state.values.set(key, { value, endsAtMs });
    return true;
  }

  const count = (key: string) => Number(read(key)?.value ?? 0);

  function add(key: string, amount: number, endsAtMs: number): number {
    const sum = count(key) + amount;
    state.values.set(key, { value: String(sum), endsAtMs });
    return sum;
  }

  const inSeconds = (seconds: number) => Date.now() + seconds * 1000;

  const conversationRecords = (ids: readonly string[]) => ids.map((id) => read(KEYS.conversation(id))?.value ?? null);

  /** Of one recipient, or of all when it is null. */
  function listOf(wanted: string | null): ConversationList {
    const newest = [...state.conversations]
      .filter(([, { recipient }]) => wanted === null || recipient === wanted)
      .sort(([, a], [, b]) => b.at - a.at)
      .slice(0, LIST_LIMIT + 1)
      .map(([id]) => id);
    return toList(newest, conversationRecords(newest));
  }

  return {
    setPaused: async (on) => (on ? writeNew(KEYS.paused, "1", Infinity) : state.values.delete(KEYS.paused)),

    isRevoked: async (id) => state.revoked.has(id),

    setRevoked: async (id, on) => {
      if (!on) return state.revoked.delete(id);
      if (state.revoked.has(id)) return false;
      state.revoked.add(id);
      return true;
    },

    gate: async (recipient, nowMs) => {
      if (read(KEYS.paused) !== null) return { state: "paused" };
      const taken = (state.minutes.get(recipient) ?? []).filter((at) => at > nowMs - MINUTE_WINDOW_MS);
      if (taken.length >= MINUTE_LIMIT) return limited(taken[0], nowMs);
      state.minutes.set(recipient, [...taken, nowMs]);
      return { state: "ok" };
    },

    takeDaySlot: async (recipient, day) => add(KEYS.day(recipient, day), 1, inSeconds(DAY_COUNTER_TTL_S)),

    spentMicroUsd: async (month) => count(KEYS.spend(month)),

    spentToday: async (recipient, day) => count(KEYS.spendDay(recipient, day)),

    addSpend: async ({ month, recipient, day }, micro) => {
      add(KEYS.spend(month), micro, inSeconds(SPEND_TTL_S));
      add(KEYS.spendDay(recipient, day), micro, inSeconds(DAY_COUNTER_TTL_S));
    },

    createConversation: async (conversation, nowMs) => {
      const { id, recipient } = conversation;
      const record = recordOf(conversation);
      if (!writeNew(KEYS.conversation(id), record, inSeconds(CONVERSATION_TTL_S))) throw new StoreUnavailable();
      state.conversations.set(id, { at: nowMs, recipient });
      for (const [old, { at }] of state.conversations) {
        if (at <= nowMs - CONVERSATION_TTL_S * 1000) state.conversations.delete(old);
      }
    },

    loadConversation: async (id) => {
      const entry = read(KEYS.conversation(id));
      return entry === null ? null : parseConversation(entry.value);
    },

    loadConversations: async (ids) => toConversations(ids, conversationRecords(ids)),

    saveConversation: async (conversation) => {
      const entry = read(KEYS.conversation(conversation.id));
      if (entry === null) return false;
      entry.value = recordOf(conversation);
      return true;
    },

    deleteConversation: async (conversation) => {
      for (const key of keysOf(conversation)) state.values.delete(key);
    },

    listConversations: async () => listOf(null),

    listConversationsOf: async (recipient) => listOf(recipient),

    saveRating: async (place, rating, endS) => {
      state.values.set(KEYS.rating(placeKey(place)), { value: JSON.stringify(rating), endsAtMs: endS * 1000 });
    },

    deleteRating: async (place) => {
      state.values.delete(KEYS.rating(placeKey(place)));
    },

    loadRatings: async (places) =>
      toRatings(places, places.map((place) => read(KEYS.rating(placeKey(place)))?.value ?? null)),

    markNotified: async (conversationId, turn, endS) => writeNew(KEYS.notified(conversationId, turn), "1", endS * 1000),

    markDayNotified: async (recipient, day) =>
      writeNew(KEYS.notifiedDay(recipient, day), "1", inSeconds(DAY_COUNTER_TTL_S)),

    lockConversation: async (id) => writeNew(KEYS.lock(id), "1", Date.now() + LOCK_TTL_MS),

    unlockConversation: async (id) => {
      state.values.delete(KEYS.lock(id));
    },

    takeReveal: async (linkId, expS) => add(KEYS.handover(linkId), 1, expS * 1000),

    revealsUsed: async (linkId) => count(KEYS.handover(linkId)),
  };
}

let upstash: Store | null = null;

/** The store of this server: Upstash, or this process's memory when `AGENT_STORE` is `memory`. */
export function store(): Store {
  const wanted = process.env.AGENT_STORE;
  if (wanted === undefined) return (upstash ??= upstashStore());
  if (wanted !== "memory") throw new Error("AGENT_STORE can only be memory");
  // Each instance there would have a memory of its own, so no limit and no revocation would hold.
  if (process.env.VERCEL !== undefined) throw new Error("AGENT_STORE=memory is refused on Vercel");
  return memoryStore();
}
