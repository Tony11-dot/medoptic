// Admin sessions: one random id per login, kept in Redis for 8 hours. The
// cookie holds the id; Redis holds only a hash of it, so reading the database
// never hands out a working login. The stored value says whose session it is
// (the owner or one admin user), which is what the patient access log records.
// Logout deletes the entry; a password change or removing a user deletes that
// person's sessions.
import "server-only";
import { createHash, randomBytes } from "crypto";
import { kv } from "./redis";

export const SESSION_SECONDS = 60 * 60 * 8;
const PREFIX = "session:";

/** Who is signed in. The owner is the original admin password; the rest are users. */
export interface AdminIdentity {
  id: string; // "owner" or the user's id
  name: string;
  isOwner: boolean;
}

export const OWNER_ID = "owner";
export const OWNER: AdminIdentity = { id: OWNER_ID, name: "Owner", isOwner: true };

interface StoredSession {
  createdAt: string;
  userId?: string; // absent on sessions made before per-user accounts: the owner's
  name?: string;
}

const keyFor = (token: string) => PREFIX + createHash("sha256").update(token).digest("hex");

/** Start a session for `who` and return the id to put in the cookie. */
export async function createSession(who: AdminIdentity): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const value: StoredSession = { createdAt: new Date(Date.now()).toISOString(), userId: who.id, name: who.name };
  await (await kv()).set(keyFor(token), value, SESSION_SECONDS);
  return token;
}

const identityOf = (s: StoredSession): AdminIdentity =>
  !s.userId || s.userId === OWNER_ID ? OWNER : { id: s.userId, name: s.name ?? s.userId, isOwner: false };

/** The signed-in admin for `token`, or null when it isn't a live session. */
export async function sessionIdentity(token: string | undefined): Promise<AdminIdentity | null> {
  // Real ids are 64 hex characters; anything else can't match, so skip Redis.
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const s = await (await kv()).get<StoredSession>(keyFor(token));
  return s ? identityOf(s) : null;
}

/** True when `token` is a live session. */
export async function isValidSession(token: string | undefined): Promise<boolean> {
  return (await sessionIdentity(token)) !== null;
}

export async function destroySession(token: string | undefined): Promise<void> {
  if (!token) return;
  await (await kv()).del(keyFor(token));
}

/** End every session of one person (password change, user removed). */
export async function destroySessionsOf(userId: string): Promise<void> {
  const store = await kv();
  const doomed: string[] = [];
  for (const key of await store.keys(`${PREFIX}*`)) {
    const s = await store.get<StoredSession>(key);
    if (s && identityOf(s).id === userId) doomed.push(key);
  }
  await store.del(...doomed);
}
