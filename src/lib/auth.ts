// Admin password and sign-in. There is no built-in password: the admin must
// have set one from the panel (stored salted + hashed) or configured
// ADMIN_PASSWORD. With neither, nobody can sign in. Sessions live in session.ts.
import "server-only";
import { scryptSync, randomBytes, timingSafeEqual } from "crypto";
import { getSettings, updateSettings } from "./db";
import { MIN_PASSWORD_LENGTH } from "./passwordRules";
import { clearHits, countHit, hitsSoFar } from "./rateLimit";
import { createSession, destroyAllSessions } from "./session";

// Failed sign-ins allowed per IP, and across everyone, in one window.
export const LOGIN_FAILS_PER_IP = 10;
export const LOGIN_FAILS_TOTAL = 100;
export const LOGIN_WINDOW_SEC = 15 * 60;
const ipKey = (ip: string) => `login-fail:ip:${ip}`;
const TOTAL_KEY = "login-fail:all";

function hash(password: string, salt: string): string {
  return scryptSync(password, salt, 64).toString("hex");
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

type PasswordCheck = "ok" | "wrong" | "unconfigured";

/** Compare a password with the saved hash, else with ADMIN_PASSWORD. */
async function checkPassword(password: string): Promise<PasswordCheck> {
  const s = await getSettings();
  if (s.passwordSalt && s.passwordHash) {
    const candidate = Buffer.from(hash(password, s.passwordSalt), "hex");
    const stored = Buffer.from(s.passwordHash, "hex");
    return candidate.length === stored.length && timingSafeEqual(candidate, stored) ? "ok" : "wrong";
  }
  const fromEnv = process.env.ADMIN_PASSWORD;
  if (!fromEnv) return "unconfigured";
  return safeEqual(password, fromEnv) ? "ok" : "wrong";
}

async function lockedOut(ip: string): Promise<boolean> {
  const [fromIp, total] = await Promise.all([hitsSoFar(ipKey(ip)), hitsSoFar(TOTAL_KEY)]);
  return fromIp >= LOGIN_FAILS_PER_IP || total >= LOGIN_FAILS_TOTAL;
}

async function recordFailure(ip: string): Promise<void> {
  await Promise.all([countHit(ipKey(ip), LOGIN_WINDOW_SEC), countHit(TOTAL_KEY, LOGIN_WINDOW_SEC)]);
}

export type LoginResult = { ok: true; token: string } | { ok: false; reason: "wrong" | "locked" };

/** Try to sign in. One log line per failure; the password is never logged. */
export async function login(ip: string, password: string): Promise<LoginResult> {
  if (await lockedOut(ip)) {
    console.warn(`[auth] login blocked: too many failed attempts (ip ${ip})`);
    return { ok: false, reason: "locked" };
  }
  const check = await checkPassword(password);
  if (check === "unconfigured") {
    console.error("[auth] login refused: no admin password is configured (set ADMIN_PASSWORD or save one in Settings)");
  }
  if (check !== "ok") {
    console.warn(`[auth] failed login (ip ${ip})`);
    await recordFailure(ip);
    return { ok: false, reason: "wrong" };
  }
  await clearHits(ipKey(ip));
  return { ok: true, token: await createSession() };
}

export type ChangePasswordResult =
  | { ok: true; token: string }
  | { ok: false; reason: "too_short" | "wrong_current" | "locked" };

/** Change the admin password. Every session ends, including the caller's, who
 * gets a fresh one so they aren't thrown out of the page they are on. A wrong
 * "current password" counts as a failed login: this form is a guessing door too. */
export async function changePassword(ip: string, current: string, next: string): Promise<ChangePasswordResult> {
  if (next.length < MIN_PASSWORD_LENGTH) return { ok: false, reason: "too_short" };
  if (await lockedOut(ip)) return { ok: false, reason: "locked" };
  if ((await checkPassword(current)) !== "ok") {
    console.warn(`[auth] failed password change: wrong current password (ip ${ip})`);
    await recordFailure(ip);
    return { ok: false, reason: "wrong_current" };
  }
  const salt = randomBytes(16).toString("hex");
  const passwordHash = hash(next, salt);
  await updateSettings((cur) => ({ ...cur, passwordSalt: salt, passwordHash }));
  await destroyAllSessions();
  console.warn(`[auth] admin password changed; all sessions ended (ip ${ip})`);
  return { ok: true, token: await createSession() };
}
