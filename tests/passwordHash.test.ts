import "./env";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { freshStore } from "./helpers";
import { addUser, findUserByEmail, saveUser, userIdFor } from "../src/lib/adminUsers";
import { changePassword, login } from "../src/lib/auth";
import { getSettings, updateSettings } from "../src/lib/db";
import { legacyScryptHash, newSalt } from "../src/lib/passwordHash";
import { OWNER } from "../src/lib/session";

const GOOD = "correct horse battery";
const ana = { name: "Ana", email: "ana@example.com", password: "ana-long-passphrase" };

beforeEach(async () => {
  await freshStore();
  delete process.env.ADMIN_PASSWORD;
  delete process.env.ADMIN_RESET_CODE;
});

/** Put a user in Redis exactly as the scrypt-era code stored it. */
async function saveOldUser() {
  const salt = newSalt();
  await saveUser({
    id: userIdFor(ana.email), name: ana.name, email: ana.email,
    salt, hash: legacyScryptHash(ana.password, salt),
    createdAt: "2026-01-01T00:00:00.000Z", createdBy: "o",
  });
}
async function saveOldOwner() {
  const salt = newSalt();
  await updateSettings((cur) => ({ ...cur, passwordSalt: salt, passwordHash: legacyScryptHash(GOOD, salt) }));
}

test("a new user's password is stored as Argon2id (m=19456, t=2, p=1) and signs in", async (t) => {
  t.mock.method(console, "warn", () => {});
  await addUser(ana, "o");
  const stored = await findUserByEmail(ana.email);
  assert.match(stored!.hash, /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  assert.equal(stored!.salt, undefined);
  assert.equal((await login("1.1.1.1", ana.email, ana.password)).ok, true);
  assert.equal((await login("1.1.1.1", ana.email, ana.password + "x")).ok, false);
});

test("a changed owner password is stored as Argon2id", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.ADMIN_PASSWORD = GOOD;
  assert.deepEqual((await changePassword("1.1.1.1", OWNER, GOOD, "a brand new passphrase")).ok, true);
  const s = await getSettings();
  assert.match(s.passwordHash!, /^\$argon2id\$/);
  assert.equal(s.passwordSalt, undefined);
  assert.equal((await login("1.1.1.1", "", "a brand new passphrase")).ok, true);
});

test("an old scrypt user still signs in and is then stored as Argon2id", async (t) => {
  t.mock.method(console, "warn", () => {});
  await saveOldUser();
  assert.doesNotMatch((await findUserByEmail(ana.email))!.hash, /^\$argon2id\$/);
  assert.equal((await login("1.1.1.1", ana.email, ana.password)).ok, true);
  const after = (await findUserByEmail(ana.email))!;
  assert.match(after.hash, /^\$argon2id\$/);
  assert.equal(after.salt, undefined);
  assert.equal((await login("1.1.1.1", ana.email, ana.password)).ok, true); // and again, now via Argon2id
});

test("an old scrypt owner password still signs in and is then stored as Argon2id", async (t) => {
  t.mock.method(console, "warn", () => {});
  await saveOldOwner();
  assert.equal((await login("1.1.1.1", "", GOOD)).ok, true);
  const s = await getSettings();
  assert.match(s.passwordHash!, /^\$argon2id\$/);
  assert.equal(s.passwordSalt, undefined);
  assert.equal((await login("1.1.1.1", "", GOOD)).ok, true);
});

test("a wrong password with an old hash fails and leaves the stored hash unchanged", async (t) => {
  t.mock.method(console, "warn", () => {});
  await saveOldUser();
  await saveOldOwner();
  const userBefore = await findUserByEmail(ana.email);
  const ownerBefore = await getSettings();
  assert.equal((await login("1.1.1.1", ana.email, "not the password")).ok, false);
  assert.equal((await login("1.1.1.1", "", "not the password")).ok, false);
  assert.deepEqual(await findUserByEmail(ana.email), userBefore);
  assert.deepEqual(await getSettings(), ownerBefore);
});

test("a wrong password with an Argon2id hash fails, and the hash stays", async (t) => {
  t.mock.method(console, "warn", () => {});
  await addUser(ana, "o");
  const before = await findUserByEmail(ana.email);
  assert.equal((await login("1.1.1.1", ana.email, "nope nope nope")).ok, false);
  assert.deepEqual(await findUserByEmail(ana.email), before);
  assert.equal((await login("1.1.1.1", "nobody@example.com", "nope nope nope")).ok, false);
});

test("a damaged stored hash fails closed", async (t) => {
  t.mock.method(console, "warn", () => {});
  await saveUser({ id: userIdFor(ana.email), name: "Ana", email: ana.email, hash: "$argon2id$garbage", createdAt: "x", createdBy: "o" });
  assert.equal((await login("1.1.1.1", ana.email, ana.password)).ok, false);
});
