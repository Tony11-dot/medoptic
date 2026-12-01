import "./env";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { advance, freshStore } from "./helpers";
import { addUser } from "../src/lib/adminUsers";
import { disableTwoFactor, login, LOGIN_FAILS_PER_ACCOUNT } from "../src/lib/auth";
import { OWNER, OWNER_ID } from "../src/lib/session";
import { base32Decode, base32Encode, codeFor, matchingStep, stepAt } from "../src/lib/totp";
import { beginEnrolment, checkSecondStep, confirmEnrolment, isTwoFactorOn, twoFactorStatus, consumeOwnerResetCode } from "../src/lib/twoFactor";

const PASSWORD = "correct horse battery";
let store: Awaited<ReturnType<typeof freshStore>>;

beforeEach(async () => {
  store = await freshStore();
  process.env.ADMIN_PASSWORD = PASSWORD;
  process.env.CRON_SECRET = "c".repeat(40);
  delete process.env.ADMIN_RESET_CODE;
});

/** The code the owner's phone shows right now. */
const codeNow = (secret: string) => codeFor(secret, stepAt(Date.now()));

/** Turn two-step on for an account the way the settings page does; returns its secret and backup codes. */
async function enrol(accountId: string) {
  const begun = await beginEnrolment(accountId, "test");
  assert.ok(begun.ok);
  const done = await confirmEnrolment(accountId, codeNow(begun.secret));
  assert.ok(done.ok);
  advance(31); // the enrolment code's step is spent; sign-in uses a fresh one
  return { secret: begun.secret, backupCodes: done.backupCodes };
}

// ---- the code itself (RFC 6238 appendix B, SHA-1, 6 digits) -----------------

test("codes match the RFC 6238 test vectors", () => {
  const secret = base32Encode(Buffer.from("12345678901234567890"));
  for (const [time, want] of [[59, "287082"], [1111111109, "081804"], [1111111111, "050471"], [1234567890, "005924"], [2000000000, "279037"]] as const) {
    assert.equal(codeFor(secret, stepAt(time * 1000)), want);
  }
});

test("base32 round-trips and refuses other characters", () => {
  const bytes = Buffer.from("hello, authenticator");
  assert.deepEqual(base32Decode(base32Encode(bytes)), bytes);
  assert.throws(() => base32Decode("not*base32"));
});

test("a code from one step either side is accepted, two steps away is not", () => {
  const secret = base32Encode(Buffer.from("12345678901234567890"));
  const now = 1_700_000_000_000;
  const step = stepAt(now);
  assert.equal(matchingStep(secret, codeFor(secret, step), now), step);
  assert.equal(matchingStep(secret, codeFor(secret, step - 1), now), step - 1);
  assert.equal(matchingStep(secret, codeFor(secret, step + 1), now), step + 1);
  assert.equal(matchingStep(secret, codeFor(secret, step - 2), now), null);
  for (const bad of ["", "12345", "1234567", "abcdef", "12 3456"]) assert.equal(matchingStep(secret, bad, now), null);
});

// ---- opt-in ---------------------------------------------------------------

test("an admin who never turned it on signs in with the password alone", async (t) => {
  t.mock.method(console, "warn", () => {});
  assert.equal((await login("1.1.1.1", "", PASSWORD)).ok, true);
  assert.equal(await isTwoFactorOn(OWNER_ID), false);
});

test("enrolment is pending until the first code proves the phone has the secret", async (t) => {
  t.mock.method(console, "warn", () => {});
  const begun = await beginEnrolment(OWNER_ID, "owner");
  assert.ok(begun.ok);
  assert.match(begun.uri, /^otpauth:\/\/totp\/Medoptic:owner\?secret=[A-Z2-7]+&issuer=Medoptic/);
  assert.equal(await isTwoFactorOn(OWNER_ID), false);
  assert.equal((await login("1.1.1.1", "", PASSWORD)).ok, true); // still not asked
  assert.deepEqual(await confirmEnrolment(OWNER_ID, "000000"), { ok: false, reason: "wrong" });
  assert.equal((await confirmEnrolment(OWNER_ID, codeNow(begun.secret))).ok, true);
  assert.equal(await isTwoFactorOn(OWNER_ID), true);
  assert.deepEqual(await twoFactorStatus(OWNER_ID), { available: true, enabled: true, backupCodesLeft: 10 });
});

test("without CRON_SECRET it cannot be offered", async () => {
  delete process.env.CRON_SECRET;
  assert.deepEqual(await beginEnrolment(OWNER_ID, "owner"), { ok: false, reason: "unavailable" });
});

// ---- sign-in ----------------------------------------------------------------

test("with it on, the password alone is not enough, and the answer comes only after the password was right", async (t) => {
  t.mock.method(console, "warn", () => {});
  const { secret } = await enrol(OWNER_ID);
  assert.deepEqual(await login("1.1.1.1", "", PASSWORD), { ok: false, reason: "code_required" });
  assert.deepEqual(await login("1.1.1.1", "", "wrong password!"), { ok: false, reason: "wrong" });
  assert.deepEqual(await login("1.1.1.1", "", PASSWORD, "000000"), { ok: false, reason: "wrong_code" });
  const ok = await login("1.1.1.1", "", PASSWORD, codeNow(secret));
  assert.equal(ok.ok, true);
});

test("a code works once: replaying it, even inside its window, is refused", async (t) => {
  t.mock.method(console, "warn", () => {});
  const { secret } = await enrol(OWNER_ID);
  const code = codeNow(secret);
  assert.equal((await login("1.1.1.1", "", PASSWORD, code)).ok, true);
  assert.deepEqual(await login("1.1.1.1", "", PASSWORD, code), { ok: false, reason: "wrong_code" });
  advance(30);
  assert.equal((await login("1.1.1.1", "", PASSWORD, codeNow(secret))).ok, true); // the next one is fine
});

test("two sign-ins racing with the same code: only one wins", async (t) => {
  t.mock.method(console, "warn", () => {});
  const { secret } = await enrol(OWNER_ID);
  const code = codeNow(secret);
  const results = await Promise.all([checkSecondStep(OWNER_ID, code), checkSecondStep(OWNER_ID, code)]);
  assert.deepEqual(results.sort(), [false, true]);
});

test("guessing codes is limited like guessing passwords", async (t) => {
  t.mock.method(console, "warn", () => {});
  await enrol(OWNER_ID);
  // Different IPs, so only the per-account limit can stop them.
  for (let i = 0; i < LOGIN_FAILS_PER_ACCOUNT; i++) {
    assert.equal((await login(`9.9.${i}.1`, "", PASSWORD, "000000")).ok, false);
  }
  assert.deepEqual(await login("8.8.8.8", "", PASSWORD, "000000"), { ok: false, reason: "locked" });
});

test("the second step works for admin users too, and is per account", async (t) => {
  t.mock.method(console, "warn", () => {});
  const added = await addUser({ name: "Dana", email: "dana@example.com", password: PASSWORD }, "Owner");
  assert.ok(added.ok);
  const { secret } = await enrol(added.user.id);
  assert.deepEqual(await login("1.1.1.1", "dana@example.com", PASSWORD), { ok: false, reason: "code_required" });
  assert.equal((await login("1.1.1.1", "dana@example.com", PASSWORD, codeNow(secret))).ok, true);
  assert.equal((await login("1.1.1.1", "", PASSWORD)).ok, true); // the owner never turned it on
});

// ---- backup codes -----------------------------------------------------------

test("a backup code signs in once; the same code again, or a made-up one, does not", async (t) => {
  t.mock.method(console, "warn", () => {});
  const { backupCodes } = await enrol(OWNER_ID);
  assert.equal(backupCodes.length, 10);
  assert.equal(new Set(backupCodes).size, 10);
  for (const c of backupCodes) assert.match(c, /^[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{2}$/);
  assert.equal((await login("1.1.1.1", "", PASSWORD, backupCodes[3].toUpperCase().replace(/-/g, " "))).ok, true);
  assert.deepEqual(await login("1.1.1.1", "", PASSWORD, backupCodes[3]), { ok: false, reason: "wrong_code" });
  assert.deepEqual(await login("1.1.1.1", "", PASSWORD, "0000-0000-00"), { ok: false, reason: "wrong_code" });
  assert.equal((await twoFactorStatus(OWNER_ID)).backupCodesLeft, 9);
});

// ---- the secret at rest -------------------------------------------------------

test("the stored record holds neither the secret nor the backup codes in clear", async () => {
  const { secret, backupCodes } = await enrol(OWNER_ID);
  const stored = JSON.stringify(await store.get("admin-2fa:owner"));
  assert.ok(stored.includes("enabled"));
  assert.ok(!stored.includes(secret));
  for (const c of backupCodes) assert.ok(!stored.includes(c.replace(/-/g, "")));
});

test("a record pasted into another account is unreadable (bound to its account)", async (t) => {
  t.mock.method(console, "error", () => {});
  const { secret } = await enrol(OWNER_ID);
  await store.set("admin-2fa:someone-else", await store.get("admin-2fa:owner"));
  assert.equal(await checkSecondStep("someone-else", codeNow(secret)), false);
});

test("after CRON_SECRET changes the old secrets cannot be read and nothing signs in", async (t) => {
  t.mock.method(console, "warn", () => {});
  t.mock.method(console, "error", () => {});
  const { secret } = await enrol(OWNER_ID);
  process.env.CRON_SECRET = "d".repeat(40);
  assert.deepEqual(await login("1.1.1.1", "", PASSWORD, codeNow(secret)), { ok: false, reason: "wrong_code" });
});

// ---- turning it off and the owner's way back ------------------------------------------

test("turning it off needs the password and a current code", async (t) => {
  t.mock.method(console, "warn", () => {});
  const { secret } = await enrol(OWNER_ID);
  assert.deepEqual(await disableTwoFactor("1.1.1.1", OWNER, "wrong password!", codeNow(secret)), { ok: false, reason: "wrong_password" });
  assert.deepEqual(await disableTwoFactor("1.1.1.1", OWNER, PASSWORD, "000000"), { ok: false, reason: "wrong_code" });
  assert.deepEqual(await disableTwoFactor("1.1.1.1", OWNER, PASSWORD, codeNow(secret)), { ok: true });
  assert.equal((await login("1.1.1.1", "", PASSWORD)).ok, true);
});

test("ADMIN_RESET_CODE as the code removes the owner's second step, once per value", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  await enrol(OWNER_ID);
  process.env.ADMIN_RESET_CODE = "r".repeat(32);
  assert.equal((await login("1.1.1.1", "", PASSWORD, "r".repeat(32))).ok, true);
  assert.equal(await isTwoFactorOn(OWNER_ID), false);
  assert.ok(warn.mock.calls.some((c) => /two-factor removed with ADMIN_RESET_CODE/.test(String(c.arguments[0]))));
  // Used up: the same value cannot remove a later enrolment.
  await enrol(OWNER_ID);
  assert.deepEqual(await login("1.1.1.1", "", PASSWORD, "r".repeat(32)), { ok: false, reason: "wrong_code" });
  assert.equal(await consumeOwnerResetCode("anything"), false);
});

test("the reset code does nothing without the password, and never works for a user's account", async (t) => {
  t.mock.method(console, "warn", () => {});
  const added = await addUser({ name: "Dana", email: "dana@example.com", password: PASSWORD }, "Owner");
  assert.ok(added.ok);
  await enrol(added.user.id);
  process.env.ADMIN_RESET_CODE = "r".repeat(32);
  assert.deepEqual(await login("1.1.1.1", "dana@example.com", PASSWORD, "r".repeat(32)), { ok: false, reason: "wrong_code" });
  assert.equal(await isTwoFactorOn(added.user.id), true);
  await enrol(OWNER_ID);
  assert.deepEqual(await login("1.1.1.1", "", "wrong password!", "r".repeat(32)), { ok: false, reason: "wrong" });
  assert.equal(await isTwoFactorOn(OWNER_ID), true);
});
