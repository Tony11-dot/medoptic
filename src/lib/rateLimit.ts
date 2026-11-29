// Rate limits kept in Redis, so they hold across serverless instances (an
// in-memory counter resets with every cold start and is per instance).
// Fixed windows: the first hit starts a window of `windowSec`, and the counter
// disappears when it ends.
import "server-only";
import { kv } from "./redis";

const key = (name: string) => `rl:${name}`;

/** Count one hit on `name` and return the total in the current window. */
export async function countHit(name: string, windowSec: number): Promise<number> {
  const store = await kv();
  const n = await store.incr(key(name));
  await store.expireIfNone(key(name), windowSec);
  return n;
}

/** Hits so far in the current window, without counting one. */
export async function hitsSoFar(name: string): Promise<number> {
  return Number((await (await kv()).get<number>(key(name))) ?? 0);
}

export async function clearHits(name: string): Promise<void> {
  await (await kv()).del(key(name));
}

/** Count one hit; true while the caller is still within `limit` per window. */
export async function rateLimit(name: string, limit: number, windowSec: number): Promise<boolean> {
  return (await countHit(name, windowSec)) <= limit;
}

/** Best-effort caller identity behind Vercel/proxies. */
export function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}
