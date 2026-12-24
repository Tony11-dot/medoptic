// The one way any admin password (owner or user) is hashed and compared, so the
// two kinds of account can't drift apart.
//
// New and changed passwords: Argon2id (OWASP: m=19456 KiB, t=2, p=1), stored as a
// PHC string ("$argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>") that carries its own
// salt and parameters. Passwords saved before that are salted scrypt (Node
// defaults, 64 bytes, hex) with the salt in a separate field; they still verify,
// and auth.ts re-saves them as Argon2id after a successful sign-in.
// Node runtime only (native module): never import this from the proxy / Edge.
import "server-only";
import { randomBytes, scryptSync, timingSafeEqual } from "crypto";
// Loaded on first use, not at import: if the native module ever failed to load on the server, logins with the
// existing scrypt hashes would keep working (only the upgrade to Argon2id would wait), instead of every login failing.
type Argon2 = typeof import("@node-rs/argon2");
let argon2: Promise<Argon2> | undefined;
const loadArgon2 = (): Promise<Argon2> => (argon2 ??= import("@node-rs/argon2"));

const ARGON2ID_OPTIONS = { algorithm: 2 /* Algorithm.Argon2id (a const enum, not importable here) */, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;
export const ARGON2ID_PREFIX = "$argon2id$";

export const isArgon2id = (stored: string): boolean => stored.startsWith(ARGON2ID_PREFIX);

/** Hash a new password with Argon2id; the result is the whole stored value (salt included). */
export const hashPassword = async (password: string): Promise<string> => (await loadArgon2()).hash(password, ARGON2ID_OPTIONS);

// ---- legacy scrypt (read-only: nothing new is ever saved this way) ----
export const newSalt = (): string => randomBytes(16).toString("hex");

/** The old scrypt hash, kept so tests can create a stored value exactly as it used to be. */
export const legacyScryptHash = (password: string, salt: string): string =>
  scryptSync(password, salt, 64).toString("hex");

function scryptMatches(password: string, salt: string, expectedHash: string): boolean {
  const candidate = Buffer.from(legacyScryptHash(password, salt), "hex");
  const stored = Buffer.from(expectedHash, "hex");
  return candidate.length === stored.length && timingSafeEqual(candidate, stored);
}

export interface PasswordVerdict {
  ok: boolean;
  /** True only when the password matched an old scrypt hash: save it again as Argon2id. */
  needsRehash: boolean;
}

/** Check `password` against a stored value of either format. `salt` is only used by the old scrypt format. */
export async function verifyPassword(password: string, salt: string | undefined, stored: string): Promise<PasswordVerdict> {
  if (isArgon2id(stored)) {
    try {
      return { ok: await (await loadArgon2()).verify(stored, password), needsRehash: false };
    } catch {
      return { ok: false, needsRehash: false }; // malformed stored value
    }
  }
  const ok = !!salt && scryptMatches(password, salt, stored);
  return { ok, needsRehash: ok };
}
