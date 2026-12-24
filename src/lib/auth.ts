// Admin sign-in. Two kinds of account:
//  - the owner: the original admin password (saved from Settings, salted +
//    hashed, else ADMIN_PASSWORD). It keeps working as it always has, so
//    nobody is locked out when per-user accounts arrive. Signing in with no
//    email means the owner.
//  - admin users: name + email + password, added by the owner (adminUsers.ts).
// There is no built-in password: with neither configured, nobody can sign in.
// Sessions live in session.ts.
import "server-only";
import { createHash, timingSafeEqual } from "crypto";
import { getSettings, updateSettings } from "./db";
import { findUserByEmail, findUserById, normalizeEmail, saveUser, userIdFor, type AdminUser } from "./adminUsers";
import { passwordProblem } from "./passwordRules";
import { hashPassword, verifyPassword } from "./passwordHash";
import { clearHits, countHit, hitsSoFar } from "./rateLimit";
import { createSession, destroySessionsOf, OWNER, OWNER_ID, type AdminIdentity } from "./session";
import { checkSecondStep, isTwoFactorOn, removeTwoFactor, consumeOwnerResetCode } from "./twoFactor";

// Failed sign-ins allowed in one window: per IP (any account) and per account FROM ONE IP.
// There is deliberately no counter shared by every address (neither per account nor for
// everyone): a limit anyone can fill from anywhere lets one script lock the whole clinic out
// of its own queue. A guesser is stopped by his own address; staff on other addresses (the
// clinic's network, their phones) keep signing in during an attack. A password guessed
// from many addresses at once is slowed (10 tries per address per 15 minutes) but not
// stopped by this code: turn on the second step for the owner (Settings) to cover that.
export const LOGIN_FAILS_PER_IP = 15;
export const LOGIN_FAILS_PER_ACCOUNT_IP = 10;
export const LOGIN_WINDOW_SEC = 15 * 60;
const ipKey = (ip: string) => `login-fail:ip:${ip}`;
const accountIpKey = (accountId: string, ip: string) => `login-fail:acct-ip:${accountId}:${ip}`;

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

type PasswordCheck = "ok" | "wrong" | "unconfigured";
// A right password that was stored in the old scrypt format carries a way to save it
// again as Argon2id. Only login() calls it, and only once the whole sign-in passed.
type Checked = { result: PasswordCheck; upgrade?: () => Promise<void> };

/** Compare with the owner's saved hash, else with ADMIN_PASSWORD.
 *
 * The way back in when the saved password is lost: set ADMIN_RESET_CODE in
 * Vercel to a new random value and redeploy. The next owner sign-in with
 * ADMIN_PASSWORD then removes the saved password (so ADMIN_PASSWORD is the
 * owner's password again) and ends every owner session. Each code works once;
 * only someone who can change Vercel's settings can use it. */
async function checkOwnerPassword(password: string): Promise<Checked> {
  const s = await getSettings();
  const fromEnv = process.env.ADMIN_PASSWORD;
  if (s.passwordHash) {
    const verdict = await verifyPassword(password, s.passwordSalt, s.passwordHash);
    if (verdict.ok) {
      const oldHash = s.passwordHash;
      return { result: "ok", upgrade: verdict.needsRehash ? () => upgradeOwnerHash(password, oldHash) : undefined };
    }
    const code = process.env.ADMIN_RESET_CODE;
    if (code && fromEnv && safeEqual(password, fromEnv)) {
      const used = createHash("sha256").update(code).digest("hex");
      if (s.ownerResetUsed !== used) {
        await updateSettings((cur) => ({ ...cur, passwordSalt: undefined, passwordHash: undefined, ownerResetUsed: used }));
        await destroySessionsOf(OWNER_ID);
        console.warn("[auth] owner password reset with ADMIN_RESET_CODE; ADMIN_PASSWORD is the owner password again");
        return { result: "ok" };
      }
    }
    return { result: "wrong" };
  }
  if (!fromEnv) return { result: "unconfigured" };
  return { result: safeEqual(password, fromEnv) ? "ok" : "wrong" };
}

/** Save the owner's password as Argon2id, unless it was changed since it was checked. */
async function upgradeOwnerHash(password: string, oldHash: string): Promise<void> {
  const hash = await hashPassword(password);
  await updateSettings((cur) => (cur.passwordHash === oldHash ? { ...cur, passwordSalt: undefined, passwordHash: hash } : cur));
}

/** Save a user's password as Argon2id, unless it was changed since it was checked. */
async function upgradeUserHash(user: AdminUser, password: string): Promise<void> {
  const hash = await hashPassword(password);
  const cur = await findUserById(user.id);
  if (!cur || cur.hash !== user.hash) return;
  await saveUser({ ...cur, salt: undefined, hash });
}

// Hashing a password for an unknown email too, so a missing account takes as
// long to refuse as a wrong password does (no way to tell which emails exist).
let dummyHash: Promise<string> | undefined;
const dummy = () => (dummyHash ??= hashPassword("no such account"));

async function checkUserPassword(user: AdminUser | null, password: string): Promise<Checked> {
  const verdict = await verifyPassword(password, user?.salt, user ? user.hash : await dummy());
  if (!(verdict.ok && user)) return { result: "wrong" };
  return { result: "ok", upgrade: verdict.needsRehash ? () => upgradeUserHash(user, password) : undefined };
}

/** The account an attempt is aimed at: the owner (no email) or the user with that email. */
function accountIdFor(email: string): string {
  return email ? userIdFor(email) : OWNER_ID;
}

async function lockedOut(ip: string, accountId: string): Promise<boolean> {
  const [fromIp, fromAccountHere] = await Promise.all([hitsSoFar(ipKey(ip)), hitsSoFar(accountIpKey(accountId, ip))]);
  return fromIp >= LOGIN_FAILS_PER_IP || fromAccountHere >= LOGIN_FAILS_PER_ACCOUNT_IP;
}

async function recordFailure(ip: string, accountId: string): Promise<void> {
  await Promise.all([countHit(ipKey(ip), LOGIN_WINDOW_SEC), countHit(accountIpKey(accountId, ip), LOGIN_WINDOW_SEC)]);
}

export type LoginResult =
  | { ok: true; token: string; admin: AdminIdentity }
  // "code_required" is only ever answered after the password was right.
  | { ok: false; reason: "wrong" | "locked" | "code_required" | "wrong_code" };

/** Try to sign in; an empty email means the owner. An account that turned on the
 * second step also needs `code` (an app code or a backup code); the same request
 * is simply sent again with it. One log line per failure; the password, the code
 * and the email are never logged. */
export async function login(ip: string, rawEmail: string, password: string, code = ""): Promise<LoginResult> {
  const email = normalizeEmail(rawEmail);
  const accountId = accountIdFor(email);
  if (await lockedOut(ip, accountId)) {
    console.warn(`[auth] login blocked: too many failed attempts (ip ${ip})`);
    return { ok: false, reason: "locked" };
  }

  let who: AdminIdentity = OWNER;
  let checked: Checked;
  if (!email) {
    checked = await checkOwnerPassword(password);
    if (checked.result === "unconfigured") {
      console.error("[auth] login refused: no admin password is configured (set ADMIN_PASSWORD or save one in Settings)");
    }
  } else {
    const user = await findUserByEmail(email);
    checked = await checkUserPassword(user, password);
    if (user) who = { id: user.id, name: user.name, isOwner: false };
  }

  if (checked.result !== "ok") {
    console.warn(`[auth] failed login (ip ${ip})`);
    await recordFailure(ip, accountId);
    return { ok: false, reason: "wrong" };
  }

  if (await isTwoFactorOn(who.id)) {
    if (!code) return { ok: false, reason: "code_required" };
    // The owner's reset code stands in for the second step once per value, and turns it off.
    const viaReset = who.isOwner && (await consumeOwnerResetCode(code));
    if (viaReset) {
      await removeTwoFactor(who.id);
      console.warn("[auth] owner two-factor removed with ADMIN_RESET_CODE; the owner can turn it on again in Settings");
    } else if (!(await checkSecondStep(who.id, code))) {
      console.warn(`[auth] failed second step: ${who.isOwner ? "owner" : `user ${who.id}`} (ip ${ip})`);
      await recordFailure(ip, accountId);
      return { ok: false, reason: "wrong_code" };
    }
  }

  // Old scrypt hash + right password + every step passed: save it as Argon2id. A failed sign-in never gets here.
  if (checked.upgrade) {
    try {
      await checked.upgrade();
    } catch (err) {
      console.error("[auth] could not save the password as Argon2id; the old hash still works", err instanceof Error ? err.message : "");
    }
  }

  // Cleared only here, after every step passed, so guessing codes is limited like guessing passwords.
  await Promise.all([clearHits(ipKey(ip)), clearHits(accountIpKey(accountId, ip))]);
  console.warn(`[auth] sign-in: ${who.isOwner ? "owner" : `user ${who.id}`} (ip ${ip})`);
  return { ok: true, token: await createSession(who), admin: who };
}

export type ChangePasswordResult =
  | { ok: true; token: string }
  | { ok: false; reason: "too_short" | "too_common" | "wrong_current" | "locked" };

/** Change the signed-in admin's own password. Every session of that person
 * ends, including this one, whose holder gets a fresh one so they aren't thrown
 * out of the page they are on. A wrong "current password" counts as a failed
 * login: this form is a guessing door too. */
export async function changePassword(
  ip: string,
  who: AdminIdentity,
  current: string,
  next: string,
): Promise<ChangePasswordResult> {
  const problem = passwordProblem(next);
  if (problem) return { ok: false, reason: problem };
  if (await lockedOut(ip, who.id)) return { ok: false, reason: "locked" };

  const user = who.isOwner ? null : await findUserById(who.id);
  const { result: check } = who.isOwner ? await checkOwnerPassword(current) : await checkUserPassword(user, current);
  if (check !== "ok") {
    console.warn(`[auth] failed password change: wrong current password (ip ${ip})`);
    await recordFailure(ip, who.id);
    return { ok: false, reason: "wrong_current" };
  }

  const hash = await hashPassword(next);
  if (user) {
    await saveUser({ ...user, salt: undefined, hash });
  } else await updateSettings((cur) => ({ ...cur, passwordSalt: undefined, passwordHash: hash }));
  await destroySessionsOf(who.id);
  console.warn(`[auth] password changed for ${who.isOwner ? "owner" : `user ${who.id}`}; their sessions ended (ip ${ip})`);
  return { ok: true, token: await createSession(who) };
}

export type DisableTwoFactorResult = { ok: true } | { ok: false; reason: "wrong_password" | "wrong_code" | "locked" };

/** Turn the second step off for the signed-in admin. It takes the password and a
 * current code, so a stolen session alone cannot remove it. Wrong answers count
 * as failed logins. */
export async function disableTwoFactor(ip: string, who: AdminIdentity, password: string, code: string): Promise<DisableTwoFactorResult> {
  if (await lockedOut(ip, who.id)) return { ok: false, reason: "locked" };
  const { result: check } = who.isOwner ? await checkOwnerPassword(password) : await checkUserPassword(await findUserById(who.id), password);
  if (check !== "ok") {
    await recordFailure(ip, who.id);
    return { ok: false, reason: "wrong_password" };
  }
  if (!(await checkSecondStep(who.id, code))) {
    await recordFailure(ip, who.id);
    return { ok: false, reason: "wrong_code" };
  }
  await removeTwoFactor(who.id);
  console.warn(`[auth] two-factor turned off by ${who.isOwner ? "owner" : `user ${who.id}`} (ip ${ip})`);
  return { ok: true };
}
