// 23 Dec 2026 audit, 2a: disabled services stay private, and booking ids cannot be probed.
import "./env";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { freshStore } from "./helpers";
import { createSession, OWNER } from "../src/lib/session";
import { SESSION_COOKIE } from "../src/lib/authCookie";
import { updateServices, updateAppointments } from "../src/lib/db";

const jar = (globalThis as unknown as { __cookieJar: Map<string, string> }).__cookieJar;
const L = { ar: "", he: "", en: "x" };
const service = (id: string, enabled: boolean) => ({ id, label: L, description: L, image: "", images: [], enabled, order: 0, createdAt: "2026-01-01T00:00:00.000Z" });

beforeEach(async () => {
  await freshStore();
  jar.clear();
  await updateServices(() => [service("on", true), service("off", false)] as never);
});

const listServices = async (query = "") => {
  const { GET } = await import("../src/app/api/services/route");
  const res = await GET(new Request(`http://localhost/api/services${query}`));
  return ((await res.json()) as { services: { id: string }[] }).services.map((s) => s.id);
};

test("anyone sees only enabled services, even with ?all=1", async () => {
  assert.deepEqual(await listServices(), ["on"]);
  assert.deepEqual(await listServices("?all=1"), ["on"]);
});

test("a signed-in admin still gets every service with ?all=1", async () => {
  jar.set(SESSION_COOKIE, await createSession(OWNER));
  assert.deepEqual((await listServices("?all=1")).sort(), ["off", "on"]);
  assert.deepEqual(await listServices(), ["on"]);
});

let n = 0;
const availability = async (qs: string, ip = `198.51.100.${++n}`) => {
  const { GET } = await import("../src/app/api/availability/route");
  return GET(new Request(`http://localhost/api/availability${qs}`, { headers: { "x-forwarded-for": ip } }));
};

test("availability?appt= answers the same way for a real and a made-up booking id", async () => {
  await updateAppointments(() => [{ id: "real-id", createdAt: "2026-01-01T00:00:00.000Z", firstName: "A", lastName: "B", phone: "0501234567", service: "on", status: "approved", reminderChannels: ["sms"], appointmentAt: "2099-01-01T09:00:00.000Z", durationMinutes: 15 }] as never);
  const real = await availability("?appt=real-id");
  const fake = await availability("?appt=00000000-0000-4000-8000-000000000000");
  assert.equal(real.status, 200);
  assert.equal(fake.status, 200);
  const shape = async (r: Response) => Object.keys((await r.json()) as object).sort();
  assert.deepEqual(await shape(real), await shape(fake));
});

test("one address can only try a handful of booking ids", async () => {
  const statuses: number[] = [];
  for (let i = 0; i < 12; i++) statuses.push((await availability(`?appt=guess-${i}`, "203.0.113.77")).status);
  assert.deepEqual(statuses.slice(0, 10), Array(10).fill(200));
  assert.deepEqual(statuses.slice(10), [429, 429]);
  assert.equal((await availability("?appt=guess-x", "203.0.113.78")).status, 200); // another address is unaffected
});

test("the normal service form of availability is not limited by that counter", async () => {
  for (let i = 0; i < 12; i++) assert.equal((await availability("?service=on", "203.0.113.90")).status, 200);
});
