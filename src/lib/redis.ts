// The one door to Redis. Sessions, rate limits, counters, the patient access
// log and backups all use the small `Kv` interface below, so each can be tested
// against an in-memory stand-in. With no Redis configured (local dev) the
// stand-in is used for real, so the admin still works on a laptop — but it
// lives in one process and forgets everything on restart.
import "server-only";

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
}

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

  return {
    async get<T>(key: string) {
      const v = alive(key);
      return v ? clone<T>(v.json) : null;
    },
    async set(key, value, ttlSec) {
      values.set(key, { json: JSON.stringify(value), expiresAt: ttlSec ? now() + ttlSec * 1000 : undefined });
    },
    async del(...keys) {
      for (const k of keys) values.delete(k);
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
  };
}

let override: Kv | null = null;
let local: Kv | null = null;
let remote: Kv | null = null;

/** The Kv to use: Redis when configured, else a process-local stand-in. */
export async function kv(): Promise<Kv> {
  if (override) return override;
  if (!redisConfigured) return (local ??= createMemoryKv());
  return (remote ??= upstashKv(await redisClient()));
}

/** Tests only: use this Kv instead (pass null to go back to the normal one). */
export function setKvForTests(replacement: Kv | null): void {
  override = replacement;
}
