import "./env";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { advance, freshStore } from "./helpers";
import { changePassword, login, LOGIN_FAILS_PER_IP, LOGIN_FAILS_TOTAL, LOGIN_WINDOW_SEC } from "../src/lib/auth";
import { createSession, destroyAllSessions, destroySession, isValidSession, SESSION_SECONDS } from "../src/lib/session";

const GOOD = "correct horse battery";

beforeEach(async () => {
  await freshStore();
  delete process.env.ADMIN_PASSWORD;
});

// ---- no built-in credentials ------------------------------------------------

test("with no password configured nobody can sign in, and the log says why", async (t) => {
  const err = t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});
  for (const guess of ["medoptic24", "", "medoptic-session-ok", "undefined"]) {
    assert.deepEqual(await login("1.1.1.1", guess), { ok: false, reason: "wrong" });
  }
  assert.match(String(err.mock.calls[0].arguments[0]), /no admin password is configured/);
});

test("ADMIN_PASSWORD from the environment works, a near miss does not", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  assert.equal((await login("1.1.1.1", GOOD)).ok, true);
  assert.equal((await login("1.1.1.1", GOOD + "x")).ok, false);
  assert.equal((await login("1.1.1.1", GOOD.slice(0, -1))).ok, false);
});

test("ADMIN_DEV_PASSWORD is not a way in any more", async (t) => {
  t.mock.method(console, "warn", () => {});
  t.mock.method(console, "error", () => {});
  process.env.ADMIN_DEV_PASSWORD = "dev-backdoor";
  assert.equal((await login("1.1.1.1", "dev-backdoor")).ok, false);
  delete process.env.ADMIN_DEV_PASSWORD;
});

// ---- sessions ---------------------------------------------------------------

test("each login gets a different random 64-hex id", async () => {
  const a = await createSession();
  const b = await createSession();
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.notEqual(a, b);
  assert.equal(await isValidSession(a), true);
  assert.equal(await isValidSession(b), true);
});

test("made-up or malformed ids are not sessions", async () => {
  await createSession();
  for (const bad of [undefined, "", "medoptic-session-ok", "0".repeat(64), "z".repeat(64)]) {
    assert.equal(await isValidSession(bad), false);
  }
});

test("a session expires after 8 hours", async () => {
  const token = await createSession();
  advance(SESSION_SECONDS - 1);
  assert.equal(await isValidSession(token), true);
  advance(2);
  assert.equal(await isValidSession(token), false);
});

test("logout ends only that session", async () => {
  const a = await createSession();
  const b = await createSession();
  await destroySession(a);
  assert.equal(await isValidSession(a), false);
  assert.equal(await isValidSession(b), true);
});

test("Redis holds a hash of the id, not the id", async () => {
  const store = await freshStore();
  const token = await createSession();
  const keys = await store.keys("*");
  assert.equal(keys.length, 1);
  assert.ok(!keys[0].includes(token));
});

test("destroyAllSessions ends every session", async () => {
  const tokens = [await createSession(), await createSession(), await createSession()];
  await destroyAllSessions();
  for (const t of tokens) assert.equal(await isValidSession(t), false);
});

// ---- password change --------------------------------------------------------

test("changing the password ends every old session and the new password works", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  const stolen = (await login("2.2.2.2", GOOD)) as { token: string };
  const result = await changePassword("1.1.1.1", GOOD, "a brand new passphrase");
  assert.equal(result.ok, true);
  assert.equal(await isValidSession(stolen.token), false);
  assert.equal(await isValidSession((result as { token: string }).token), true);
  // The saved password now rules; the environment one no longer opens anything.
  assert.equal((await login("1.1.1.1", "a brand new passphrase")).ok, true);
  assert.equal((await login("1.1.1.1", GOOD)).ok, false);
});

test("new passwords need 10 characters; the wrong current password is refused", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  assert.deepEqual(await changePassword("1.1.1.1", GOOD, "123456789"), { ok: false, reason: "too_short" });
  assert.equal((await changePassword("1.1.1.1", GOOD, "1234567890")).ok, true);
  assert.deepEqual(await changePassword("1.1.1.1", "nope", "another long one"), { ok: false, reason: "wrong_current" });
});

// ---- login rate limit -------------------------------------------------------

test("10 failures from one IP lock that IP out, even for the right password", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  for (let i = 0; i < LOGIN_FAILS_PER_IP; i++) {
    assert.deepEqual(await login("9.9.9.9", "wrong" + i), { ok: false, reason: "wrong" });
  }
  assert.deepEqual(await login("9.9.9.9", GOOD), { ok: false, reason: "locked" });
  // Another address is unaffected.
  assert.equal((await login("8.8.8.8", GOOD)).ok, true);
  // One log line per failed attempt, never containing the password.
  const lines = warn.mock.calls.map((c) => String(c.arguments[0]));
  assert.equal(lines.filter((l) => l.includes("failed login")).length, LOGIN_FAILS_PER_IP);
  assert.ok(lines.every((l) => !l.includes("wrong") && !l.includes(GOOD)));
});

test("the lock ends after 15 minutes", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  for (let i = 0; i < LOGIN_FAILS_PER_IP; i++) await login("9.9.9.9", "x");
  assert.equal((await login("9.9.9.9", GOOD)).ok, false);
  advance(LOGIN_WINDOW_SEC + 1);
  assert.equal((await login("9.9.9.9", GOOD)).ok, true);
});

test("a successful login clears that IP's failures", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  for (let i = 0; i < LOGIN_FAILS_PER_IP - 1; i++) await login("9.9.9.9", "x");
  assert.equal((await login("9.9.9.9", GOOD)).ok, true);
  for (let i = 0; i < LOGIN_FAILS_PER_IP - 1; i++) await login("9.9.9.9", "x");
  assert.equal((await login("9.9.9.9", GOOD)).ok, true);
});

test("a global ceiling stops a spread-out attack across many IPs", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  for (let i = 0; i < LOGIN_FAILS_TOTAL; i++) await login(`10.0.${Math.floor(i / 5)}.${i % 5}`, "x");
  assert.deepEqual(await login("7.7.7.7", GOOD), { ok: false, reason: "locked" });
});

test("guessing the current password on the change form counts toward the lock", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  for (let i = 0; i < LOGIN_FAILS_PER_IP; i++) await changePassword("9.9.9.9", "x", "a long enough one");
  assert.deepEqual(await changePassword("9.9.9.9", GOOD, "a long enough one"), { ok: false, reason: "locked" });
});
