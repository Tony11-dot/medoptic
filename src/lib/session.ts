// Admin sessions: one random id per login, kept in Redis for 8 hours. The
// cookie holds the id; Redis holds only a hash of it, so reading the database
// never hands out a working login. Logout deletes the entry, and changing the
// admin password deletes them all.
import "server-only";
import { createHash, randomBytes } from "crypto";
import { kv } from "./redis";

export const SESSION_SECONDS = 60 * 60 * 8;
const PREFIX = "session:";

const keyFor = (token: string) => PREFIX + createHash("sha256").update(token).digest("hex");

/** Start a session and return the id to put in the cookie. */
export async function createSession(): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await (await kv()).set(keyFor(token), { createdAt: new Date().toISOString() }, SESSION_SECONDS);
  return token;
}

/** True when `token` is a live session. */
export async function isValidSession(token: string | undefined): Promise<boolean> {
  // Real ids are 64 hex characters; anything else can't match, so skip Redis.
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return false;
  return (await (await kv()).get(keyFor(token))) !== null;
}

export async function destroySession(token: string | undefined): Promise<void> {
  if (!token) return;
  await (await kv()).del(keyFor(token));
}

/** End every session (used when the admin password changes). */
export async function destroyAllSessions(): Promise<void> {
  const store = await kv();
  await store.del(...(await store.keys(`${PREFIX}*`)));
}
