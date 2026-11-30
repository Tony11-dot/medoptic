// Salted scrypt: the one way any admin password (owner or user) is hashed and
// compared, so the two kinds of account can't drift apart.
import "server-only";
import { randomBytes, scryptSync, timingSafeEqual } from "crypto";

export const newSalt = (): string => randomBytes(16).toString("hex");

export const hashPassword = (password: string, salt: string): string =>
  scryptSync(password, salt, 64).toString("hex");

/** True when `password` hashes to `expectedHash` under `salt` (constant time). */
export function passwordMatches(password: string, salt: string, expectedHash: string): boolean {
  const candidate = Buffer.from(hashPassword(password, salt), "hex");
  const stored = Buffer.from(expectedHash, "hex");
  return candidate.length === stored.length && timingSafeEqual(candidate, stored);
}
