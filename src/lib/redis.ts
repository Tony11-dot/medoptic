// The one door to Redis. Sessions, rate limits, counters, the patient access
// log and backups all use the small `Kv` interface below, so each can be tested
// against an in-memory stand-in. With no Redis configured (local dev) the
// stand-in is used for real, so the admin still works on a laptop — but it
// lives in one process and forgets everything on restart.
import "server-only";
import { randomUUID } from "crypto";

export const redisConfigured = !!process.env.KV_REST_API_URL && !!process.env.KV_REST_API_TOKEN;

type RedisClient = import("@upstash/redis").Redis;
let _redis: RedisClient | null = null;

/** The raw Upstash client (db.ts needs it for its compare-and-set script). */
export async function redisClient(): Promise<RedisClient> {
  if (_redis) return _redis;
  const { Redis } = await import("@upstash/redis");
  _redis = new Redis({ url: process.env.KV_REST_API_URL!, token: process.env.KV_REST_API_TOKEN! });
  return _redis;
}

/** The handful of Redis operations the security code needs. Values are JSON. */
export interface Kv {
  get<T>(key: string): Promise<T | null>;
  /** Store a value; with `ttlSec` it disappears after that many seconds. */
  set(key: string, value: unknown, ttlSec?: number): Promise<void>;
  del(...keys: string[]): Promise<void>;
  /** Add one and return the new total (a missing key counts as 0). */
  incr(key: string): Promise<number>;
  /** Give a key a lifetime only if it has none yet (so a counter can't live for ever). */
  expireIfNone(key: string, ttlSec: number): Promise<void>;
  /** Push to the front of a list. */
  lpush(key: string, value: unknown): Promise<void>;
  /** Keep only the first `max` items of a list. */
  ltrim(key: string, max: number): Promise<void>;
  lrange<T>(key: string, start: number, stop: number): Promise<T[]>;
  /** Every key matching a glob such as `session:*`. */
  keys(pattern: string): Promise<string[]>;
  /** Store a value only if the key does not exist yet. True when this call stored it. */
  setIfAbsent(key: string, value: unknown, ttlSec?: number): Promise<boolean>;
  /** Several values in one round trip (null where a key is missing). */
  mget<T>(keys: string[]): Promise<(T | null)[]>;
  /** Members of a sorted set, highest score first. */
  zrangeRev(key: string): Promise<string[]>;
  /** All-or-nothing: if every `require` holds, apply every op, atomically. False when a requirement failed. */
  txn(t: Txn): Promise<boolean>;
}

/** A condition on a key's raw stored text: it equals `eq`, is missing, or exists. */
export type TxnRequire = { key: string; eq: string } | { key: string; absent: true } | { key: string; present: true };
/** `set` takes the value as JSON text. */
export type TxnOp =
  | { op: "set"; key: string; value: string }
  | { op: "del"; key: string }
  | { op: "incr"; key: string }
  | { op: "zadd"; key: string; score: number; member: string }
  | { op: "zrem"; key: string; member: string };
export interface Txn {
  require: TxnRequire[];
  ops: TxnOp[];
  /** Makes a retry of the same transaction a no-op if the first try already applied. */
  token?: string;
}

// The same check-then-apply, run inside Redis in one step. Keys are only read
// by `require` and written by `ops`; nothing else can run in between.
const TXN_SCRIPT = `
local spec = cjson.decode(ARGV[1])
if spec.token and redis.call('EXISTS', 'txn:done:' .. spec.token) == 1 then return 1 end
for _, c in ipairs(spec.require) do
  local v = redis.call('GET', c.key)
  if c.absent then
    if v ~= false then return 0 end
  elseif c.present then
    if v == false then return 0 end
  elseif v ~= c.eq then
    return 0
  end
end
for _, o in ipairs(spec.ops) do
  if o.op == 'set' then redis.call('SET', o.key, o.value)
  elseif o.op == 'del' then redis.call('DEL', o.key)
  elseif o.op == 'incr' then redis.call('INCR', o.key)
  elseif o.op == 'zadd' then redis.call('ZADD', o.key, o.score, o.member)
  elseif o.op == 'zrem' then redis.call('ZREM', o.key, o.member)
  end
end
if spec.token then redis.call('SET', 'txn:done:' .. spec.token, '1', 'EX', 120) end
return 1`;

function upstashKv(r: RedisClient): Kv {
  return {
    get: async <T>(key: string) => (await r.get<T>(key)) ?? null,
    set: async (key, value, ttlSec) => {
      if (ttlSec) await r.set(key, value, { ex: ttlSec });
      else await r.set(key, value);
    },
    del: async (...keys) => {
      if (keys.length) await r.del(...keys);
    },
    incr: (key) => r.incr(key),
    expireIfNone: async (key, ttlSec) => {
      await r.expire(key, ttlSec, "NX");
    },
    lpush: async (key, value) => {
      await r.lpush(key, value);
    },
    ltrim: async (key, max) => {
      await r.ltrim(key, 0, max - 1);
    },
    lrange: <T>(key: string, start: number, stop: number) => r.lrange<T>(key, start, stop),
    keys: async (pattern) => {
      const found: string[] = [];
      let cursor = "0";
      do {
        const [next, batch] = await r.scan(cursor, { match: pattern, count: 200 });
        cursor = String(next);
        found.push(...batch);
      } while (cursor !== "0");
      return found;
    },
    setIfAbsent: async (key, value, ttlSec) => {
      const res = ttlSec ? await r.set(key, value, { nx: true, ex: ttlSec }) : await r.set(key, value, { nx: true });
      return res === "OK";
    },
    mget: async <T>(keys: string[]) => (keys.length ? ((await r.mget<(T | null)[]>(...keys)) ?? []) : []),
    zrangeRev: async (key) => (await r.zrange<string[]>(key, 0, -1, { rev: true })).map(String),
    txn: async (t) => {
      const token = t.token ?? randomUUID(); // a retried network call must not apply twice
      const keys = [...new Set([...t.require.map((c) => c.key), ...t.ops.map((o) => o.key)])];
      let lastErr: unknown;
      for (let i = 0; i < 3; i++) {
        try {
          return (await r.eval(TXN_SCRIPT, keys, [JSON.stringify({ ...t, token })])) === 1;
        } catch (err) {
          lastErr = err;
          await new Promise((res) => setTimeout(res, 80 * (i + 1)));
        }
      }
      throw lastErr;
    },
  };
}

/** An in-memory Kv with real expiry. `now` is injectable so tests can move time. */
export function createMemoryKv(now: () => number = Date.now): Kv {
  // Lists are stored as JSON arrays in the same map, so they expire like any key.
  const values = new Map<string, { json: string; expiresAt?: number }>();
  const alive = (key: string) => {
    const v = values.get(key);
    if (v?.expiresAt !== undefined && v.expiresAt <= now()) values.delete(key);
    return values.get(key);
  };
  const clone = <T>(json: string) => JSON.parse(json) as T;
  const matches = (pattern: string, key: string) =>
    new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`).test(key);
  const listOf = (key: string) => {
    const v = alive(key);
    return v ? clone<string[]>(v.json) : [];
  };
  const putList = (key: string, items: string[]) =>
    values.set(key, { json: JSON.stringify(items), expiresAt: alive(key)?.expiresAt });
  const zsets = new Map<string, Map<string, number>>();

  return {
    async get<T>(key: string) {
      const v = alive(key);
      return v ? clone<T>(v.json) : null;
    },
    async set(key, value, ttlSec) {
      values.set(key, { json: JSON.stringify(value), expiresAt: ttlSec ? now() + ttlSec * 1000 : undefined });
    },
    async del(...keys) {
      for (const k of keys) {
        values.delete(k);
        zsets.delete(k);
      }
    },
    async incr(key) {
      const v = alive(key);
      const n = (v ? Number(clone<number>(v.json)) : 0) + 1;
      values.set(key, { json: JSON.stringify(n), expiresAt: v?.expiresAt });
      return n;
    },
    async expireIfNone(key, ttlSec) {
      const v = alive(key);
      if (v && v.expiresAt === undefined) v.expiresAt = now() + ttlSec * 1000;
    },
    async lpush(key, value) {
      putList(key, [JSON.stringify(value), ...listOf(key)]);
    },
    async ltrim(key, max) {
      putList(key, listOf(key).slice(0, max));
    },
    async lrange<T>(key: string, start: number, stop: number) {
      return listOf(key)
        .slice(start, stop === -1 ? undefined : stop + 1)
        .map((j) => clone<T>(j));
    },
    async keys(pattern) {
      return [...values.keys()].filter((k) => alive(k) && matches(pattern, k));
    },
    async setIfAbsent(key, value, ttlSec) {
      if (alive(key)) return false;
      values.set(key, { json: JSON.stringify(value), expiresAt: ttlSec ? now() + ttlSec * 1000 : undefined });
      return true;
    },
    async mget<T>(keys: string[]) {
      return keys.map((k) => {
        const v = alive(k);
        return v ? clone<T>(v.json) : null;
      });
    },
    async zrangeRev(key) {
      return [...(zsets.get(key) ?? new Map<string, number>())]
        .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1))
        .map(([m]) => m);
    },
    // No awaits between the check and the apply, so nothing can run in between.
    async txn(t) {
      if (t.token && alive(`txn:done:${t.token}`)) return true;
      for (const c of t.require) {
        const v = alive(c.key)?.json;
        if ("absent" in c ? v !== undefined : "present" in c ? v === undefined : v !== c.eq) return false;
      }
      for (const o of t.ops) {
        if (o.op === "set") values.set(o.key, { json: o.value, expiresAt: alive(o.key)?.expiresAt });
        else if (o.op === "del") {
          values.delete(o.key);
          zsets.delete(o.key);
        } else if (o.op === "incr") {
          const v = alive(o.key);
          values.set(o.key, { json: String((v ? Number(v.json) : 0) + 1), expiresAt: v?.expiresAt });
        } else if (o.op === "zadd") {
          if (!zsets.has(o.key)) zsets.set(o.key, new Map());
          zsets.get(o.key)!.set(o.member, o.score);
        } else zsets.get(o.key)?.delete(o.member);
      }
      if (t.token) values.set(`txn:done:${t.token}`, { json: "1", expiresAt: now() + 120_000 });
      return true;
    },
  };
}

let override: Kv | null = null;
let remote: Kv | null = null;
// Next builds pages and API routes as separate bundles, each with its own copy of this module, so a plain
// module variable would give the admin page and the API two different "Redis" when none is configured
// (a session made by the login route was then unknown to the admin pages). One shared object fixes that locally.
const shared = globalThis as unknown as { __medopticLocalKv?: Kv };

/** The Kv to use: Redis when configured, else a process-local stand-in. */
export async function kv(): Promise<Kv> {
  if (override) return override;
  if (!redisConfigured) return (shared.__medopticLocalKv ??= createMemoryKv());
  return (remote ??= upstashKv(await redisClient()));
}

/** True when the Kv comes from a test (so code can use it without Redis configured). */
export const kvIsOverridden = () => override !== null;

/** Tests only: use this Kv instead (pass null to go back to the normal one). */
export function setKvForTests(replacement: Kv | null): void {
  override = replacement;
}
