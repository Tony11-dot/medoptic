// Perf audit items 4, 6, 7: no extra request for the services, a small admin overview, one batched read for admin users.
import "./env";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import path from "node:path";
import { freshStore } from "./helpers";
import { createSession, OWNER } from "../src/lib/session";
import { SESSION_COOKIE } from "../src/lib/authCookie";
import { updateAppointments } from "../src/lib/db";
import { addUser, listUsers } from "../src/lib/adminUsers";

const jar = (globalThis as unknown as { __cookieJar: Map<string, string> }).__cookieJar;
let store: Awaited<ReturnType<typeof freshStore>>;
beforeEach(async () => {
  store = await freshStore();
  jar.clear();
});

const appt = (id: string, createdAt: string) => ({ id, createdAt, firstName: "F" + id, lastName: "L", phone: "0501234567", email: "secret@example.com", notes: "private note", service: "s", status: "approved", reminderChannels: ["sms"], appointmentAt: "2099-01-01T09:00:00.000Z" });
const get = async (qs = "") => {
  const { GET } = await import("../src/app/api/appointments/route");
  return GET(new Request(`http://localhost/api/appointments${qs}`), { params: Promise.resolve({}) });
};

test("the overview summary is admin only", async () => {
  assert.equal((await get("?summary=1")).status, 401);
});

test("the overview summary holds the two counts and the 5 newest, with only name, phone and status", async () => {
  jar.set(SESSION_COOKIE, await createSession(OWNER));
  const now = new Date();
  const old = new Date(now.getFullYear() - 1, 0, 15).toISOString();
  const list = [...Array.from({ length: 7 }, (_, i) => appt(String(i), new Date(now.getTime() - i * 60_000).toISOString())), appt("old1", old), appt("old2", old)];
  await updateAppointments(() => list as never);
  const res = await get("?summary=1");
  assert.equal(res.status, 200);
  const d = (await res.json()) as { total: number; thisMonth: number; recent: Record<string, unknown>[] };
  assert.equal(d.total, 9);
  assert.equal(d.thisMonth, 7);
  assert.deepEqual(d.recent.map((r) => r.id), ["0", "1", "2", "3", "4"]);
  for (const r of d.recent) assert.deepEqual(Object.keys(r).sort(), ["firstName", "id", "lastName", "phone", "status"]);
  assert.ok(!JSON.stringify(d).includes("secret@example.com") && !JSON.stringify(d).includes("private note"));
});

test("without ?summary=1 the full list is returned as before", async () => {
  jar.set(SESSION_COOKIE, await createSession(OWNER));
  await updateAppointments(() => [appt("a", new Date().toISOString())] as never);
  const d = (await (await get()).json()) as { appointments: unknown[] };
  assert.equal(d.appointments.length, 1);
});

test("the admin user list is one batched read, not one read per user", async () => {
  for (let i = 0; i < 4; i++) await addUser({ name: `User ${i}`, email: `user${i}@example.com`, password: "correct-horse-battery-" + i }, "Owner");
  let gets = 0;
  let mgets = 0;
  const realGet = store.get.bind(store);
  const realMget = store.mget.bind(store);
  (store as { get: typeof store.get }).get = ((k: string) => (gets++, realGet(k))) as never;
  (store as { mget: typeof store.mget }).mget = ((k: string[]) => (mgets++, realMget(k))) as never;
  const users = await listUsers();
  assert.equal(users.length, 4);
  assert.deepEqual(users.map((u) => u.name), ["User 0", "User 1", "User 2", "User 3"]);
  assert.equal(gets, 0);
  assert.equal(mgets, 1);
});

test("the booking form gets the services from the page and only asks the server when it has none", async () => {
  const src = await fs.readFile(path.resolve(__dirname, "../src/components/site/Booking.tsx"), "utf8");
  assert.match(src, /enabledServices\?: Service\[\]/);
  assert.match(src, /if \(enabledServices\) return;/);
  const page = await fs.readFile(path.resolve(__dirname, "../src/app/page.tsx"), "utf8");
  assert.match(page, /<Booking[^>]*enabledServices=\{enabledServices\}/);
});
