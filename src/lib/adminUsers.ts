// Per-person admin accounts. The existing admin password stays as the "owner"
// account (see auth.ts) so nobody is locked out; the owner can add people here.
// Each user is one Redis value `admin-user:<id>`, where the id is derived from
// the email address: the same email can't be added twice, and no list value
// needs a read-modify-write (the Kv has no compare-and-set).
import "server-only";
import { createHash } from "crypto";
import { kv } from "./redis";
import { passwordProblem } from "./passwordRules";
import { hashPassword } from "./passwordHash";
import { destroySessionsOf } from "./session";

const PREFIX = "admin-user:";
const MAX_USERS = 25;

export interface AdminUser {
  id: string;
  name: string;
  email: string; // lower-cased
  salt?: string; // only on accounts saved before Argon2id (old scrypt hash); Argon2id carries its own
  hash: string;
  createdAt: string;
  createdBy: string; // the owner's name at the time
}

/** What the admin page may see: never the salt or hash. */
export type PublicAdminUser = Pick<AdminUser, "id" | "name" | "email" | "createdAt" | "createdBy">;

export const normalizeEmail = (email: string): string => email.trim().toLowerCase();
const looksLikeEmail = (e: string) => e.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

/** The id for an email: stable, and safe to use in a Redis key. */
export const userIdFor = (email: string): string =>
  createHash("sha256").update(normalizeEmail(email)).digest("hex").slice(0, 24);

export async function findUserByEmail(email: string): Promise<AdminUser | null> {
  return (await kv()).get<AdminUser>(PREFIX + userIdFor(email));
}

export async function findUserById(id: string): Promise<AdminUser | null> {
  if (!/^[0-9a-f]{24}$/.test(id)) return null;
  return (await kv()).get<AdminUser>(PREFIX + id);
}

export async function saveUser(user: AdminUser): Promise<void> {
  await (await kv()).set(PREFIX + user.id, user);
}

const toPublic = ({ id, name, email, createdAt, createdBy }: AdminUser): PublicAdminUser => ({
  id,
  name,
  email,
  createdAt,
  createdBy,
});

export async function listUsers(): Promise<PublicAdminUser[]> {
  const store = await kv();
  // One batched read for every admin account, not one request per account.
  const users = await store.mget<AdminUser>(await store.keys(`${PREFIX}*`));
  return users
    .filter((u): u is AdminUser => u !== null)
    .map(toPublic)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export type AddUserResult =
  | { ok: true; user: PublicAdminUser }
  | { ok: false; reason: "invalid_name" | "invalid_email" | "too_short" | "too_common" | "exists" | "too_many" };

export async function addUser(
  input: { name: string; email: string; password: string },
  createdBy: string,
): Promise<AddUserResult> {
  const name = input.name.trim().slice(0, 80);
  const email = normalizeEmail(input.email);
  if (!name) return { ok: false, reason: "invalid_name" };
  if (!looksLikeEmail(email)) return { ok: false, reason: "invalid_email" };
  const problem = passwordProblem(input.password);
  if (problem) return { ok: false, reason: problem };
  if (await findUserByEmail(email)) return { ok: false, reason: "exists" };
  if ((await listUsers()).length >= MAX_USERS) return { ok: false, reason: "too_many" };
  const user: AdminUser = {
    id: userIdFor(email),
    name,
    email,
    hash: await hashPassword(input.password),
    createdAt: new Date(Date.now()).toISOString(),
    createdBy,
  };
  await saveUser(user);
  return { ok: true, user: toPublic(user) };
}

/** Delete a user and end their sessions at once. False when there is no such user. */
export async function removeUser(id: string): Promise<boolean> {
  if (!(await findUserById(id))) return false;
  await (await kv()).del(PREFIX + id);
  await destroySessionsOf(id);
  return true;
}
