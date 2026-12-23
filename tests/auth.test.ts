import "./env";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { advance, freshStore } from "./helpers";
import { addUser, listUsers, removeUser } from "../src/lib/adminUsers";
import { changePassword, login, LOGIN_FAILS_PER_ACCOUNT_IP, LOGIN_FAILS_PER_IP, LOGIN_WINDOW_SEC } from "../src/lib/auth";
import { createSession, destroySessionsOf, destroySession, isValidSession, sessionIdentity, SESSION_SECONDS, OWNER, OWNER_ID } from "../src/lib/session";

const GOOD = "correct horse battery";

beforeEach(async () => {
  await freshStore();
  delete process.env.ADMIN_PASSWORD;
  delete process.env.ADMIN_RESET_CODE;
});

// ---- no built-in credentials ------------------------------------------------

test("with no password configured nobody can sign in, and the log says why", async (t) => {
  const err = t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});
  for (const guess of ["medoptic24", "", "medoptic-session-ok", "undefined"]) {
    assert.deepEqual(await login("1.1.1.1", "", guess), { ok: false, reason: "wrong" });
  }
  assert.match(String(err.mock.calls[0].arguments[0]), /no admin password is configured/);
});

test("ADMIN_PASSWORD from the environment works, a near miss does not", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  assert.equal((await login("1.1.1.1", "", GOOD)).ok, true);
  assert.equal((await login("1.1.1.1", "", GOOD + "x")).ok, false);
  assert.equal((await login("1.1.1.1", "", GOOD.slice(0, -1))).ok, false);
});

test("ADMIN_DEV_PASSWORD is not a way in any more", async (t) => {
  t.mock.method(console, "warn", () => {});
  t.mock.method(console, "error", () => {});
  process.env.ADMIN_DEV_PASSWORD = "dev-backdoor";
  assert.equal((await login("1.1.1.1", "", "dev-backdoor")).ok, false);
  delete process.env.ADMIN_DEV_PASSWORD;
});

// ---- sessions ---------------------------------------------------------------

test("each login gets a different random 64-hex id", async () => {
  const a = await createSession(OWNER);
  const b = await createSession(OWNER);
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.notEqual(a, b);
  assert.equal(await isValidSession(a), true);
  assert.equal(await isValidSession(b), true);
});

test("made-up or malformed ids are not sessions", async () => {
  await createSession(OWNER);
  for (const bad of [undefined, "", "medoptic-session-ok", "0".repeat(64), "z".repeat(64)]) {
    assert.equal(await isValidSession(bad), false);
  }
});

test("a session expires after 8 hours", async () => {
  const token = await createSession(OWNER);
  advance(SESSION_SECONDS - 1);
  assert.equal(await isValidSession(token), true);
  advance(2);
  assert.equal(await isValidSession(token), false);
});

test("logout ends only that session", async () => {
  const a = await createSession(OWNER);
  const b = await createSession(OWNER);
  await destroySession(a);
  assert.equal(await isValidSession(a), false);
  assert.equal(await isValidSession(b), true);
});

test("Redis holds a hash of the id, not the id", async () => {
  const store = await freshStore();
  const token = await createSession(OWNER);
  const keys = await store.keys("*");
  assert.equal(keys.length, 1);
  assert.ok(!keys[0].includes(token));
});

test("destroySessionsOf ends every session", async () => {
  const tokens = [await createSession(OWNER), await createSession(OWNER), await createSession(OWNER)];
  await destroySessionsOf(OWNER_ID);
  for (const t of tokens) assert.equal(await isValidSession(t), false);
});

// ---- password change --------------------------------------------------------

test("changing the password ends every old session and the new password works", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  const stolen = (await login("2.2.2.2", "", GOOD)) as { token: string };
  const result = await changePassword("1.1.1.1", OWNER, GOOD, "a brand new passphrase");
  assert.equal(result.ok, true);
  assert.equal(await isValidSession(stolen.token), false);
  assert.equal(await isValidSession((result as { token: string }).token), true);
  // The saved password now rules; the environment one no longer opens anything.
  assert.equal((await login("1.1.1.1", "", "a brand new passphrase")).ok, true);
  assert.equal((await login("1.1.1.1", "", GOOD)).ok, false);
});

test("new passwords need 10 characters and can't be common; the wrong current password is refused", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  assert.deepEqual(await changePassword("1.1.1.1", OWNER, GOOD, "123456789"), { ok: false, reason: "too_short" });
  assert.deepEqual(await changePassword("1.1.1.1", OWNER, GOOD, "1234567890"), { ok: false, reason: "too_common" });
  assert.equal((await changePassword("1.1.1.1", OWNER, GOOD, "lenses-and-frames-77")).ok, true);
  assert.deepEqual(await changePassword("1.1.1.1", OWNER, "nope", "another long one"), { ok: false, reason: "wrong_current" });
});

// ---- login rate limit -------------------------------------------------------

test("failures from one IP on one account lock that IP out of it, even for the right password", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  for (let i = 0; i < LOGIN_FAILS_PER_ACCOUNT_IP; i++) {
    assert.deepEqual(await login("9.9.9.9", "", "wrong" + i), { ok: false, reason: "wrong" });
  }
  assert.deepEqual(await login("9.9.9.9", "", GOOD), { ok: false, reason: "locked" });
  // Another address is unaffected.
  assert.equal((await login("8.8.8.8", "", GOOD)).ok, true);
  // One log line per failed attempt, never containing the password.
  const lines = warn.mock.calls.map((c) => String(c.arguments[0]));
  assert.equal(lines.filter((l) => l.includes("failed login")).length, LOGIN_FAILS_PER_ACCOUNT_IP);
  assert.ok(lines.every((l) => !l.includes("wrong") && !l.includes(GOOD)));
});

test("the lock ends after 15 minutes", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  for (let i = 0; i < LOGIN_FAILS_PER_ACCOUNT_IP; i++) await login("9.9.9.9", "", "x");
  assert.equal((await login("9.9.9.9", "", GOOD)).ok, false);
  advance(LOGIN_WINDOW_SEC + 1);
  assert.equal((await login("9.9.9.9", "", GOOD)).ok, true);
});

test("a successful login clears that IP's failures", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  for (let i = 0; i < LOGIN_FAILS_PER_ACCOUNT_IP - 1; i++) await login("9.9.9.9", "", "x");
  assert.equal((await login("9.9.9.9", "", GOOD)).ok, true);
  for (let i = 0; i < LOGIN_FAILS_PER_ACCOUNT_IP - 1; i++) await login("9.9.9.9", "", "x");
  assert.equal((await login("9.9.9.9", "", GOOD)).ok, true);
});

test("a spread-out attack on the owner never locks the real owner out", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  const ana2 = { name: "Ana", email: "ana2@example.com", password: "another long passphrase" };
  await addUser(ana2, "o");
  // 300 wrong passwords from 300 different addresses, aimed at the owner and at one staff member
  for (let i = 0; i < 300; i++) await login(`10.0.${Math.floor(i / 50)}.${i % 50}`, i % 2 ? ana2.email : "", "x");
  assert.equal((await login("7.7.7.7", "", GOOD)).ok, true);
  assert.equal((await login("7.7.7.8", ana2.email, ana2.password)).ok, true);
});

test("one address trying many accounts is stopped by the per-address ceiling", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  for (let i = 0; i < LOGIN_FAILS_PER_IP; i++) await login("6.6.6.6", `nobody${i}@example.com`, "x");
  assert.deepEqual(await login("6.6.6.6", "", GOOD), { ok: false, reason: "locked" });
  assert.equal((await login("6.6.6.7", "", GOOD)).ok, true);
});

test("guessing the current password on the change form counts toward the lock", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  for (let i = 0; i < LOGIN_FAILS_PER_ACCOUNT_IP; i++) await changePassword("9.9.9.9", OWNER, "x", "a long enough one");
  assert.deepEqual(await changePassword("9.9.9.9", OWNER, GOOD, "a long enough one"), { ok: false, reason: "locked" });
});

// ---- per-user admin accounts -------------------------------------------------

const ana = { name: "Ana Cohen", email: "Ana@Example.com", password: "ana's long password" };

test("the owner adds a user; that user signs in with email + password and the owner password still works", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  const added = await addUser(ana, OWNER.name);
  assert.equal(added.ok, true);
  const user = await login("1.1.1.1", " ana@example.com ", ana.password); // case/space-insensitive email
  assert.equal(user.ok, true);
  const me = await sessionIdentity((user as { token: string }).token);
  assert.deepEqual(me, { id: (added as { user: { id: string } }).user.id, name: "Ana Cohen", isOwner: false });
  // The owner is unaffected, and a user's password is not the owner password.
  const owner = await login("1.1.1.1", "", GOOD);
  assert.deepEqual(await sessionIdentity((owner as { token: string }).token), OWNER);
  assert.equal((await login("1.1.1.1", "", ana.password)).ok, false);
  assert.equal((await login("1.1.1.1", ana.email, GOOD)).ok, false);
});

test("sessions made before per-user accounts (no user id stored) are the owner's", async () => {
  const store = await freshStore();
  const token = "cd".repeat(32);
  const { createHash } = await import("node:crypto");
  await store.set("session:" + createHash("sha256").update(token).digest("hex"), { createdAt: "2026-11-29T00:00:00Z" });
  assert.deepEqual(await sessionIdentity(token), OWNER);
});

test("user rules: name, email, 10-character password, no duplicates; the hash never leaves the store layer", async () => {
  const store = await freshStore();
  assert.deepEqual(await addUser({ ...ana, name: "  " }, "o"), { ok: false, reason: "invalid_name" });
  assert.deepEqual(await addUser({ ...ana, email: "nope" }, "o"), { ok: false, reason: "invalid_email" });
  assert.deepEqual(await addUser({ ...ana, password: "123456789" }, "o"), { ok: false, reason: "too_short" });
  assert.equal((await addUser(ana, "o")).ok, true);
  assert.deepEqual(await addUser({ ...ana, email: "ANA@example.com" }, "o"), { ok: false, reason: "exists" });
  const listed = await listUsers();
  assert.equal(listed.length, 1);
  assert.deepEqual(Object.keys(listed[0]).sort(), ["createdAt", "createdBy", "email", "id", "name"]);
  // Stored salted-and-hashed: the password itself is nowhere in Redis.
  for (const k of await store.keys("*")) assert.ok(!JSON.stringify(await store.get(k)).includes(ana.password));
});

test("removing a user ends their sessions and shuts the door; other sessions stay", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  const { user } = (await addUser(ana, "o")) as { user: { id: string } };
  const anaSession = (await login("1.1.1.1", ana.email, ana.password)) as { token: string };
  const ownerSession = (await login("1.1.1.1", "", GOOD)) as { token: string };
  assert.equal(await removeUser(user.id), true);
  assert.equal(await isValidSession(anaSession.token), false);
  assert.equal(await isValidSession(ownerSession.token), true);
  assert.equal((await login("1.1.1.1", ana.email, ana.password)).ok, false);
  assert.equal(await removeUser(user.id), false);
});

test("a user's password change ends only that user's sessions", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  const { user } = (await addUser(ana, "o")) as { user: { id: string } };
  const who = { id: user.id, name: ana.name, isOwner: false };
  const old = (await login("1.1.1.1", ana.email, ana.password)) as { token: string };
  const ownerSession = (await login("1.1.1.1", "", GOOD)) as { token: string };
  assert.deepEqual(await changePassword("1.1.1.1", who, "wrong one", "a brand new passphrase"), { ok: false, reason: "wrong_current" });
  const changed = await changePassword("1.1.1.1", who, ana.password, "a brand new passphrase");
  assert.equal(changed.ok, true);
  assert.equal(await isValidSession(old.token), false);
  assert.equal(await isValidSession((changed as { token: string }).token), true);
  assert.equal(await isValidSession(ownerSession.token), true);
  assert.equal((await login("1.1.1.1", ana.email, ana.password)).ok, false);
  assert.equal((await login("1.1.1.1", ana.email, "a brand new passphrase")).ok, true);
});

test("an owner password change no longer signs the users out", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  await addUser(ana, "o");
  const anaSession = (await login("1.1.1.1", ana.email, ana.password)) as { token: string };
  await changePassword("1.1.1.1", OWNER, GOOD, "a brand new passphrase");
  assert.equal(await isValidSession(anaSession.token), true);
});

test("limits are per account and per address: one address locks itself out of one account, nobody else", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  await addUser(ana, "o");
  for (let i = 0; i < LOGIN_FAILS_PER_ACCOUNT_IP; i++) await login("10.1.0.1", ana.email, "nope");
  assert.deepEqual(await login("10.1.0.1", ana.email, ana.password), { ok: false, reason: "locked" });
  assert.equal((await login("3.3.3.3", ana.email, ana.password)).ok, true); // another address still signs in
  assert.equal((await login("10.1.0.1", "", GOOD)).ok, true); // the owner is a different account
});

test("failed logins for unknown emails are counted too, and say nothing about which emails exist", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  await addUser(ana, "o");
  assert.deepEqual(await login("4.4.4.4", "ghost@example.com", "whatever long"), { ok: false, reason: "wrong" });
  assert.deepEqual(await login("4.4.4.4", ana.email, "whatever long"), { ok: false, reason: "wrong" });
  const lines = warn.mock.calls.map((c) => String(c.arguments[0]));
  assert.ok(lines.every((l) => !l.includes("ghost") && !l.toLowerCase().includes("ana@")));
});

// ---- owner reset from Vercel ------------------------------------------------

test("a saved owner password wins over ADMIN_PASSWORD until a reset code is set", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  const first = await login("1.1.1.1", "", GOOD);
  assert.equal(first.ok, true);
  const saved = "a different saved password";
  const changed = await changePassword("1.1.1.1", OWNER, GOOD, saved);
  assert.equal(changed.ok, true);
  // ADMIN_PASSWORD alone no longer opens it.
  assert.equal((await login("1.1.1.2", "", GOOD)).ok, false);
  // With a reset code, ADMIN_PASSWORD gets in once, the saved password goes, old owner sessions end.
  const before = changed.ok ? changed.token : "";
  process.env.ADMIN_RESET_CODE = "reset-one";
  assert.equal((await login("1.1.1.3", "", GOOD)).ok, true);
  assert.equal(await isValidSession(before), false);
  assert.equal((await login("1.1.1.4", "", saved)).ok, false);
  assert.equal((await login("1.1.1.4", "", GOOD)).ok, true);
});

test("a reset code works once, needs ADMIN_PASSWORD, and a new code works again", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  await login("1.1.1.1", "", GOOD);
  await changePassword("1.1.1.1", OWNER, GOOD, "saved password one");
  process.env.ADMIN_RESET_CODE = "reset-one";
  // A wrong password never triggers the reset.
  assert.equal((await login("1.1.1.2", "", "not the env password")).ok, false);
  assert.equal((await login("1.1.1.2", "", GOOD)).ok, true);
  // Saved again after the reset: the same code doesn't reset a second time.
  await changePassword("1.1.1.2", OWNER, GOOD, "saved password two");
  assert.equal((await login("1.1.1.3", "", GOOD)).ok, false);
  assert.equal((await login("1.1.1.3", "", "saved password two")).ok, true);
  // A fresh code does.
  process.env.ADMIN_RESET_CODE = "reset-two";
  assert.equal((await login("1.1.1.4", "", GOOD)).ok, true);
  assert.equal((await login("1.1.1.5", "", "saved password two")).ok, false);
});

test("a reset code without ADMIN_PASSWORD does nothing", async (t) => {
  t.mock.method(console, "warn", () => {});
  t.mock.method(console, "error", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  await login("1.1.1.1", "", GOOD);
  await changePassword("1.1.1.1", OWNER, GOOD, "saved password one");
  delete process.env.ADMIN_PASSWORD;
  process.env.ADMIN_RESET_CODE = "reset-one";
  assert.equal((await login("1.1.1.2", "", "")).ok, false);
  assert.equal((await login("1.1.1.2", "", "saved password one")).ok, true);
});

